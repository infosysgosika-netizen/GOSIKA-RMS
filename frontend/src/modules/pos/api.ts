import { api, getData, getPaginated, postData } from '@/lib/api/client'
import type { ApiEnvelope, Order, Product, RestaurantTable } from '@/types'
import type {
  CheckoutPayload,
  CheckoutResponse,
  CreateOrderPayload,
  HeldOrder,
  PosMenuCategory,
  PosMenuResponse,
} from '@/modules/pos/types'

function asArray<T>(value: unknown, keys: string[] = []): T[] {
  if (Array.isArray(value)) return value as T[]
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    for (const key of [...keys, 'data', 'items', 'results']) {
      if (Array.isArray(record[key])) return record[key] as T[]
    }
  }
  return []
}

function normaliseCategory(raw: unknown): PosMenuCategory {
  const record = (raw ?? {}) as Record<string, unknown>
  const id = Number(record.id)
  return {
    id: Number.isFinite(id) ? id : 0,
    name: typeof record.name === 'string' ? record.name : 'Uncategorised',
    slug: typeof record.slug === 'string' ? record.slug : undefined,
    image_url: typeof record.image_url === 'string' ? record.image_url : null,
    sort_order: typeof record.sort_order === 'number' ? record.sort_order : 0,
    products: Array.isArray(record.products) ? (record.products as Product[]) : [],
  }
}

function normaliseMenu(payload: unknown): PosMenuResponse {
  const record = (payload ?? {}) as Record<string, unknown>
  const rawCategories = asArray<unknown>(record.categories, ['categories'])
  const rawProducts = asArray<Product>(record.products, ['products'])

  let categories = rawCategories.map(normaliseCategory)

  if (categories.length === 0 && rawProducts.length > 0) {
    const groups = new Map<number, PosMenuCategory>()
    rawProducts.forEach((product) => {
      const groupId = Number(product.category_id ?? 0)
      const existing = groups.get(groupId)
      if (existing) {
        existing.products.push(product)
        return
      }
      groups.set(groupId, {
        id: groupId,
        name: product.category?.name ?? 'Menu',
        products: [product],
        sort_order: 0,
      })
    })
    categories = Array.from(groups.values())
  }

  if (rawProducts.length > 0) {
    categories = categories.map((category) => {
      if (category.products.length > 0) return category
      return {
        ...category,
        products: rawProducts.filter(
          (product) => Number(product.category_id) === category.id,
        ),
      }
    })
  }

  categories = categories.filter((category) => category.products.length > 0)
  categories.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))

  const settings =
    record.settings && typeof record.settings === 'object'
      ? (record.settings as Record<string, unknown>)
      : undefined

  return {
    categories,
    settings: settings as PosMenuResponse['settings'],
    tax_inclusive:
      typeof record.tax_inclusive === 'boolean'
        ? record.tax_inclusive
        : typeof settings?.tax_inclusive === 'boolean'
          ? settings.tax_inclusive
          : undefined,
    service_charge_rate:
      typeof record.service_charge_rate === 'number'
        ? record.service_charge_rate
        : typeof settings?.service_charge_rate === 'number'
          ? settings.service_charge_rate
          : undefined,
  }
}

function unwrapOrder(payload: Order | { order: Order }): Order {
  if (payload && typeof payload === 'object' && 'order' in payload) {
    return payload.order
  }
  return payload as Order
}

async function fetchOpenOrders(paymentStatus: string): Promise<Order[]> {
  const result = await getPaginated<Order>('/orders', {
    payment_status: paymentStatus,
    per_page: 25,
    sort_by: 'created_at',
    sort_dir: 'desc',
  })
  return result.data
}

export const posApi = {
  menu: async (): Promise<PosMenuResponse> => {
    const data = await getData<unknown>('/pos/menu')
    return normaliseMenu(data)
  },

  tables: async (): Promise<RestaurantTable[]> => {
    const data = await getData<unknown>('/pos/tables')
    return asArray<RestaurantTable>(data, ['tables', 'floor'])
  },

  heldOrders: async (): Promise<HeldOrder[]> => {
    const data = await getData<unknown>('/pos/held-orders')
    return asArray<HeldOrder>(data, ['orders', 'held_orders'])
  },

  createOrder: (payload: CreateOrderPayload): Promise<Order> =>
    postData<Order>('/pos/orders', payload),

  holdOrder: (id: number): Promise<Order> =>
    postData<Order>(`/pos/orders/${id}/hold`),

  resumeOrder: async (id: number): Promise<Order> => {
    const data = await postData<Order | { order: Order }>(`/pos/orders/${id}/resume`)
    return unwrapOrder(data)
  },

  getOrder: (id: number): Promise<Order> => getData<Order>(`/orders/${id}`),

  checkout: (id: number, payload: CheckoutPayload): Promise<CheckoutResponse> =>
    postData<CheckoutResponse>(`/pos/orders/${id}/checkout`, payload),

  /** Existing unpaid / partially paid bills. */
  openOrders: async (): Promise<Order[]> => {
    const results = await Promise.allSettled([
      fetchOpenOrders('unpaid'),
      fetchOpenOrders('partial'),
    ])
    const fulfilled = results.filter(
      (result): result is PromiseFulfilledResult<Order[]> => result.status === 'fulfilled',
    )
    if (fulfilled.length === 0) {
      const rejected = results.find(
        (result): result is PromiseRejectedResult => result.status === 'rejected',
      )
      throw rejected?.reason ?? new Error('Unable to load open bills.')
    }
    const byId = new Map<number, Order>()
    fulfilled.forEach((result) => {
      result.value.forEach((order) => byId.set(order.id, order))
    })
    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    )
  },

  /**
   * Discarding a held cart cancels the draft order. The documented cancel
   * endpoint lives under `/orders/{id}/cancel`; we use it rather than inventing
   * a POS-specific delete endpoint.
   */
  discardHeld: (id: number): Promise<Order> =>
    postData<Order>(`/orders/${id}/cancel`, {
      reason: 'Held order discarded from POS',
    }),

  /** Re-exported for convenience so pages do not need to import the axios client. */
  listOrders: async (params?: Record<string, unknown>) => {
    const response = await api.get<ApiEnvelope<Order[]>>('/orders', { params })
    return {
      data: response.data.data,
      meta: response.data.meta,
    }
  },
}
