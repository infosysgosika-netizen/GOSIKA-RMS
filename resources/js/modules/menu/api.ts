import { getData, normalizeApiError, postData } from '@/lib/api/client'
import type {
  MenuCategory,
  MenuModifierGroup,
  MenuModifierOption,
  MenuProduct,
  MenuVariant,
  OrderingSettings,
  OrderTracking,
  PaymentMethodOption,
  PublicMenu,
  PublicOrderPayload,
  PublicOrderResult,
  PublicTable,
  TrackingItem,
  TrackingModifier,
} from './types'

export const publicMenuKeys = {
  all: ['public-menu'] as const,
  menu: (restaurantSlug: string, branchSlug: string, tableToken?: string | null) =>
    [...publicMenuKeys.all, restaurantSlug, branchSlug, tableToken ?? 'no-table'] as const,
  tracking: (trackingToken: string) => ['public-order-track', trackingToken] as const,
}

type UnknownRecord = Record<string, unknown>

function asRecord(value: unknown): UnknownRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function str(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value
  if (typeof value === 'number') return String(value)
  return null
}

function num(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = num(value, Number.NaN)
  return Number.isFinite(parsed) ? parsed : null
}

function bool(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value
  if (value === 1 || value === '1' || value === 'true') return true
  if (value === 0 || value === '0' || value === 'false') return false
  return null
}

function mediaUrl(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value
  const record = asRecord(value)
  if (!record) return null
  return str(record.url) ?? str(record.src) ?? str(record.path)
}

function statusLabel(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Cash',
  esewa: 'eSewa',
  khalti: 'Khalti',
  fonepay: 'Fonepay',
  card: 'Card',
  bank_transfer: 'Bank transfer',
  online: 'Online payment',
}

const DEFAULT_PAYMENT_METHODS: PaymentMethodOption[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'esewa', label: 'eSewa' },
  { value: 'khalti', label: 'Khalti' },
  { value: 'fonepay', label: 'Fonepay' },
  { value: 'card', label: 'Card' },
]

function normalizePaymentMethods(value: unknown): PaymentMethodOption[] {
  const seen = new Set<string>()
  const methods: PaymentMethodOption[] = []

  asArray(value).forEach((entry) => {
    if (typeof entry === 'string') {
      const key = entry.trim().toLowerCase()
      if (!key || seen.has(key)) return
      seen.add(key)
      methods.push({ value: key, label: PAYMENT_LABELS[key] ?? statusLabel(key) })
      return
    }
    const record = asRecord(entry)
    if (!record) return
    const key =
      str(record.value) ??
      str(record.key) ??
      str(record.slug) ??
      (typeof record.id === 'string' ? record.id : null) ??
      str(record.name)
    if (!key) return
    const normalizedKey = key.trim().toLowerCase()
    if (seen.has(normalizedKey)) return
    seen.add(normalizedKey)
    methods.push({
      value: normalizedKey,
      label:
        str(record.label) ??
        str(record.name) ??
        PAYMENT_LABELS[normalizedKey] ??
        statusLabel(normalizedKey),
    })
  })

  return methods.length ? methods : DEFAULT_PAYMENT_METHODS
}

function normalizeVariant(value: unknown, index: number, fallbackPrice: number): MenuVariant {
  const record = asRecord(value) ?? {}
  return {
    id: num(record.id, index + 1),
    name: str(record.name) ?? str(record.label) ?? `Option ${index + 1}`,
    price: num(record.price ?? record.sale_price ?? record.unit_price, fallbackPrice),
    is_default: bool(record.is_default ?? record.default) ?? index === 0,
    is_available: bool(record.is_available ?? record.available) ?? true,
  }
}

function normalizeModifierOption(value: unknown, index: number): MenuModifierOption {
  const record = asRecord(value) ?? {}
  return {
    id: num(record.id, index + 1),
    name: str(record.name) ?? str(record.label) ?? `Option ${index + 1}`,
    price: num(record.price ?? record.price_adjustment ?? record.additional_price),
    is_default: bool(record.is_default ?? record.default) ?? false,
    is_available: bool(record.is_available ?? record.available) ?? true,
  }
}

function normalizeModifierGroup(value: unknown, index: number): MenuModifierGroup {
  const record = asRecord(value) ?? {}
  const optionsSource = asArray(record.options).length
    ? asArray(record.options)
    : asArray(record.modifier_options).length
      ? asArray(record.modifier_options)
      : asArray(record.items)
  const options = optionsSource.map(normalizeModifierOption)
  const typeRaw = str(record.type) ?? str(record.selection_type)
  const type: 'single' | 'multiple' =
    typeRaw === 'single' || typeRaw === 'radio' || bool(record.is_multiple) === false
      ? 'single'
      : typeRaw === 'multiple' || typeRaw === 'checkbox' || bool(record.is_multiple) === true
        ? 'multiple'
        : (numOrNull(record.max_select) ?? 1) > 1
          ? 'multiple'
          : 'single'
  const minSelect = Math.max(0, num(record.min_select, bool(record.is_required) ? 1 : 0))
  const maxSelectRaw = numOrNull(record.max_select)
  const maxSelect = type === 'single' ? 1 : maxSelectRaw ?? (options.length || null)

  return {
    id: num(record.id, index + 1),
    name: str(record.name) ?? str(record.title) ?? `Choice ${index + 1}`,
    type,
    is_required: bool(record.is_required ?? record.required) ?? minSelect > 0,
    min_select: minSelect,
    max_select: maxSelect,
    options,
  }
}

function normalizeProduct(
  value: unknown,
  index: number,
  fallbackCategoryId: number,
): MenuProduct {
  const record = asRecord(value) ?? {}
  const category = asRecord(record.category)
  const basePrice = num(record.price ?? record.base_price ?? record.unit_price)
  const variants = asArray(record.variants).map((variant, variantIndex) =>
    normalizeVariant(variant, variantIndex, basePrice),
  )
  const modifiersSource = asArray(record.modifiers).length
    ? asArray(record.modifiers)
    : asArray(record.modifier_groups).length
      ? asArray(record.modifier_groups)
      : asArray(record.options)
  const modifiers = modifiersSource.map(normalizeModifierGroup)
  const availability = str(record.availability ?? record.stock_status)?.toLowerCase()
  const explicitlyUnavailable =
    bool(record.is_available ?? record.available ?? record.is_active) === false ||
    bool(record.is_sold_out ?? record.sold_out) === true ||
    availability === 'unavailable' ||
    availability === 'out_of_stock' ||
    availability === 'sold_out'
  const lowestVariantPrice = variants.length
    ? Math.min(...variants.filter((variant) => variant.is_available).map((variant) => variant.price))
    : basePrice

  return {
    id: num(record.id, index + 1),
    category_id: num(record.category_id, category ? num(category.id, fallbackCategoryId) : fallbackCategoryId),
    name: str(record.name) ?? str(record.title) ?? `Item ${index + 1}`,
    description: str(record.description) ?? str(record.details),
    image_url: mediaUrl(record.image_url ?? record.image ?? record.photo_url ?? record.thumbnail_url),
    price: Number.isFinite(lowestVariantPrice) ? lowestVariantPrice : basePrice,
    is_available: !explicitlyUnavailable,
    is_featured: bool(record.is_featured ?? record.featured) ?? false,
    preparation_time: numOrNull(record.preparation_time ?? record.prep_time),
    variants,
    modifiers,
  }
}

function normalizeCategory(
  value: unknown,
  index: number,
  flatProducts: MenuProduct[],
): MenuCategory {
  const record = asRecord(value) ?? {}
  const id = num(record.id, index + 1)
  const productSource = asArray(record.products).length
    ? asArray(record.products)
    : asArray(record.items).length
      ? asArray(record.items)
      : flatProducts.filter((product) => product.category_id === id)

  return {
    id,
    name: str(record.name) ?? str(record.title) ?? `Category ${index + 1}`,
    description: str(record.description),
    image_url: mediaUrl(record.image_url ?? record.image),
    products: productSource.map((product, productIndex) =>
      normalizeProduct(product, productIndex, id),
    ),
  }
}

function normalizeSettings(
  value: UnknownRecord,
  root: UnknownRecord,
  restaurantCurrency: string,
): OrderingSettings {
  const settings = asRecord(value) ?? {}
  const read = (key: string) => settings[key] ?? root[key]
  const currency =
    str(read('currency')) ?? str(restaurantCurrency) ?? str(root.currency) ?? 'NPR'
  const estimated =
    numOrNull(read('estimated_prep_time')) ??
    numOrNull(read('estimated_prep_minutes')) ??
    numOrNull(read('prep_time_minutes')) ??
    numOrNull(read('estimated_ready_minutes')) ??
    numOrNull(read('average_prep_time'))
  const esewaFlows = read('esewa_flows')

  return {
    currency,
    taxInclusive:
      bool(read('tax_inclusive') ?? read('prices_include_tax') ?? read('tax_included')) ?? true,
    taxRate: num(read('tax_rate') ?? read('vat_rate') ?? read('tax_percentage'), 13),
    requirePhone:
      bool(
        read('require_phone') ??
          read('require_customer_phone') ??
          read('customer_phone_required') ??
          read('phone_required'),
      ) ?? true,
    paymentMethods: normalizePaymentMethods(
      read('payment_methods') ?? read('payment_options') ?? read('payment_method'),
    ),
    esewaFlows: (Array.isArray(esewaFlows) ? esewaFlows : [])
      .filter((flow: unknown): flow is 'epay' | 'intent' => flow === 'epay' || flow === 'intent'),
    allowDineIn: bool(read('allow_dine_in') ?? read('dine_in_enabled')) ?? true,
    allowTakeaway: bool(read('allow_takeaway') ?? read('takeaway_enabled')) ?? true,
    allowDelivery: bool(read('allow_delivery') ?? read('delivery_enabled')) ?? false,
    estimatedPrepMinutes: estimated,
    serviceChargeRate: num(read('service_charge_rate') ?? read('service_charge_percent')),
    minOrder: numOrNull(read('min_order') ?? read('min_order_value')),
  }
}

export function normalizePublicMenu(
  payload: unknown,
  context: { restaurantSlug: string; branchSlug: string; tableToken?: string | null },
): PublicMenu {
  const root = asRecord(payload) ?? {}
  const menu = asRecord(root.menu) ?? root
  const restaurantRaw =
    asRecord(root.restaurant) ?? asRecord(menu.restaurant) ?? asRecord(root.tenant) ?? {}
  const branchRaw = asRecord(root.branch) ?? asRecord(menu.branch) ?? {}
  const settingsRaw =
    asRecord(root.settings) ??
    asRecord(root.ordering_settings) ??
    asRecord(root.ordering) ??
    asRecord(menu.settings) ??
    root

  const currency = str(settingsRaw.currency) ?? str(restaurantRaw.currency) ?? 'NPR'
  const restaurant = {
    name: str(restaurantRaw.name) ?? str(root.restaurant_name) ?? 'Restaurant',
    slug: str(restaurantRaw.slug) ?? context.restaurantSlug,
    logo_url: mediaUrl(
      restaurantRaw.logo_url ?? restaurantRaw.logo ?? root.logo_url ?? restaurantRaw.avatar_url,
    ),
    cover_url: mediaUrl(
      restaurantRaw.cover_url ??
        restaurantRaw.cover_image_url ??
        restaurantRaw.banner_url ??
        root.cover_url,
    ),
    description: str(restaurantRaw.description) ?? str(restaurantRaw.about),
    phone: str(restaurantRaw.phone) ?? str(root.phone),
    address: str(restaurantRaw.address) ?? str(root.address),
    currency,
  }

  const branch = {
    id: branchRaw.id == null ? null : num(branchRaw.id),
    name: str(branchRaw.name) ?? str(root.branch_name) ?? 'Main branch',
    slug: str(branchRaw.slug) ?? context.branchSlug,
    address: str(branchRaw.address) ?? str(root.branch_address),
    phone: str(branchRaw.phone) ?? str(root.branch_phone),
    opening_hours:
      str(branchRaw.opening_hours) ??
      str(branchRaw.hours) ??
      str(root.opening_hours),
  }

  const tableRaw = root.table ?? menu.table
  const tableRecord = asRecord(tableRaw)
  const tableString = typeof tableRaw === 'string' ? tableRaw : null
  const tableLabel =
    str(tableRecord?.label) ??
    str(tableRecord?.number) ??
    str(tableRecord?.name) ??
    str(root.table_label) ??
    str(root.table_name) ??
    tableString
  const tableId = tableRecord?.id == null ? null : num(tableRecord.id)
  const table: PublicTable | null = tableLabel
    ? {
        id: tableId,
        number:
          str(tableRecord?.number) ?? str(root.table_number) ?? tableLabel,
        name: str(tableRecord?.name),
        label: tableLabel,
      }
    : null

  const explicitTableValid = bool(
    root.table_valid ?? root.is_table_valid ?? root.valid_table ?? menu.table_valid,
  )
  const tableInvalid = Boolean(
    context.tableToken && (explicitTableValid === false || !table),
  )

  const flatProductsRaw = asArray(root.products).length
    ? asArray(root.products)
    : asArray(menu.products)
  const flatProducts = flatProductsRaw.map((product, index) =>
    normalizeProduct(product, index, 0),
  )
  const categorySource = asArray(root.categories).length
    ? asArray(root.categories)
    : asArray(menu.categories).length
      ? asArray(menu.categories)
      : asArray(root.menu_categories)

  let categories = categorySource.map((category, index) =>
    normalizeCategory(category, index, flatProducts),
  )

  if (categories.length && flatProducts.length) {
    const assigned = new Set(categories.flatMap((category) => category.products.map((p) => p.id)))
    flatProducts.forEach((product) => {
      if (assigned.has(product.id)) return
      const category = categories.find((entry) => entry.id === product.category_id)
      if (category) category.products.push(product)
    })
  }

  if (!categories.length && flatProducts.length) {
    const grouped = new Map<number, MenuProduct[]>()
    flatProducts.forEach((product) => {
      const list = grouped.get(product.category_id) ?? []
      list.push(product)
      grouped.set(product.category_id, list)
    })
    categories = [...grouped.entries()].map(([id, products]) => ({
      id,
      name: products[0] ? 'Menu' : `Category ${id}`,
      description: null,
      image_url: null,
      products,
    }))
  }

  if (!categories.length && !flatProducts.length) {
    const productsInsideMenu = asArray(menu.products)
    if (productsInsideMenu.length) {
      categories = [
        {
          id: 1,
          name: 'Menu',
          description: null,
          image_url: null,
          products: productsInsideMenu.map((product, index) =>
            normalizeProduct(product, index, 0),
          ),
        },
      ]
    }
  }

  return {
    restaurant,
    branch,
    table,
    tableInvalid,
    categories,
    settings: normalizeSettings(settingsRaw, root, currency),
  }
}

export async function fetchPublicMenu(
  restaurantSlug: string,
  branchSlug: string,
  tableToken?: string | null,
): Promise<PublicMenu> {
  const url = `/public/menu/${encodeURIComponent(restaurantSlug)}/${encodeURIComponent(branchSlug)}`

  try {
    const payload = await getData<unknown>(url, tableToken ? { table: tableToken } : undefined)
    return normalizePublicMenu(payload, { restaurantSlug, branchSlug, tableToken })
  } catch (error) {
    if (!tableToken) throw error
    const status = normalizeApiError(error).status
    if (status !== 400 && status !== 404 && status !== 422) throw error

    const payload = await getData<unknown>(url)
    const menu = normalizePublicMenu(payload, {
      restaurantSlug,
      branchSlug,
      tableToken: null,
    })
    return { ...menu, table: null, tableInvalid: true }
  }
}

export async function submitPublicOrder(payload: PublicOrderPayload): Promise<PublicOrderResult> {
  const response = await postData<unknown>('/public/orders', payload)
  const root = asRecord(response) ?? {}
  const order = asRecord(root.order) ?? root

  return {
    orderId: root.order_id == null && order.id == null ? null : num(root.order_id ?? order.id),
    orderNumber:
      str(root.order_number) ?? str(order.order_number) ?? str(order.number) ?? 'Order placed',
    trackingToken:
      str(root.tracking_token) ??
      str(order.tracking_token) ??
      str(root.trackingToken) ??
      null,
    status: str(root.status) ?? str(order.status) ?? 'pending',
    total: numOrNull(root.total) ?? numOrNull(order.total),
    estimatedReadyAt:
      str(root.estimated_ready_at) ??
      str(order.estimated_ready_at) ??
      str(root.estimated_time) ??
      null,
    payment: (() => {
      const payment = asRecord(root.payment)
      const fields = asRecord(payment?.fields)
      const flow = payment?.flow
      if (!payment || (flow !== 'epay' && flow !== 'intent')) return undefined

      return {
        flow,
        transaction_uuid: str(payment.transaction_uuid) ?? '',
        form_url: str(payment.form_url) ?? undefined,
        fields: fields
          ? Object.fromEntries(Object.entries(fields).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
          : undefined,
        deeplink: str(payment.deeplink) ?? undefined,
        booking_id: str(payment.booking_id) ?? undefined,
      }
    })(),
  }
}

function normalizeTrackingModifier(value: unknown, index: number): TrackingModifier {
  const record = asRecord(value) ?? {}
  return {
    id: num(record.id, index + 1),
    name: str(record.name) ?? str(record.option_name) ?? 'Modifier',
    price: num(record.price),
    quantity: Math.max(1, num(record.quantity, 1)),
  }
}

function normalizeTrackingItem(value: unknown, index: number): TrackingItem {
  const record = asRecord(value) ?? {}
  const quantity = Math.max(1, num(record.quantity, 1))
  const unitPrice = num(record.unit_price ?? record.price)
  return {
    id: num(record.id, index + 1),
    productName:
      str(record.product_name) ?? str(record.name) ?? str(record.title) ?? `Item ${index + 1}`,
    image_url: mediaUrl(record.image_url),
    variantName: str(record.variant_name),
    quantity,
    unitPrice,
    total: num(record.total, unitPrice * quantity),
    notes: str(record.notes),
    modifiers: asArray(record.modifiers).map(normalizeTrackingModifier),
  }
}

export function normalizeOrderTracking(payload: unknown): OrderTracking {
  const root = asRecord(payload) ?? {}
  const order = asRecord(root.order) ?? root
  const restaurant = asRecord(order.restaurant) ?? asRecord(root.restaurant) ?? {}
  const branch = asRecord(order.branch) ?? asRecord(root.branch) ?? {}
  const customer = asRecord(order.customer)
  const customerName = str(customer?.name) ?? str(order.customer_name)
  const itemsSource = asArray(order.items).length
    ? asArray(order.items)
    : asArray(order.order_items).length
      ? asArray(order.order_items)
      : asArray(root.items)

  return {
    orderNumber:
      str(order.order_number) ?? str(root.order_number) ?? str(order.number) ?? 'Your order',
    status: (str(order.status) ?? str(root.status) ?? 'pending').toLowerCase(),
    type: str(order.type) ?? str(root.type) ?? 'dine_in',
    total: num(order.total ?? root.total),
    subtotal: num(order.subtotal ?? root.subtotal),
    taxAmount: num(order.tax_amount ?? root.tax_amount),
    serviceCharge: num(order.service_charge ?? order.service_charge_amount ?? root.service_charge),
    discountAmount: num(order.discount_amount ?? root.discount_amount),
    currency: str(order.currency) ?? str(restaurant.currency) ?? str(root.currency) ?? 'NPR',
    items: itemsSource.map(normalizeTrackingItem),
    customerName: customerName ? customerName.trim().split(/\s+/)[0] : null,
    placedAt: str(order.created_at) ?? str(root.created_at),
    confirmedAt:
      str(order.confirmed_at) ?? str(order.accepted_at) ?? str(root.confirmed_at),
    preparingAt:
      str(order.preparing_at) ?? str(order.started_at) ?? str(root.preparing_at),
    readyAt: str(order.ready_at) ?? str(root.ready_at),
    completedAt: str(order.completed_at) ?? str(root.completed_at),
    cancelledAt: str(order.cancelled_at) ?? str(root.cancelled_at),
    cancellationReason:
      str(order.cancellation_reason) ?? str(order.cancel_reason) ?? str(root.cancellation_reason),
    estimatedReadyAt:
      str(order.estimated_ready_at) ??
      str(order.estimated_time) ??
      str(order.ready_eta) ??
      str(root.estimated_ready_at),
    restaurant: {
      name: str(restaurant.name) ?? 'Restaurant',
      slug: str(restaurant.slug),
      logo_url: mediaUrl(restaurant.logo_url ?? restaurant.logo),
      phone: str(restaurant.phone),
    },
    branch: {
      name: str(branch.name) ?? 'Main branch',
      slug: str(branch.slug),
      address: str(branch.address),
      phone: str(branch.phone),
    },
  }
}

export async function fetchOrderTracking(trackingToken: string): Promise<OrderTracking> {
  const payload = await getData<unknown>(
    `/public/orders/${encodeURIComponent(trackingToken)}/status`,
  )
  return normalizeOrderTracking(payload)
}

export async function fetchEsewaPaymentStatus(transactionUuid: string): Promise<{ status: string }> {
  return getData<{ status: string }>(
    `/public/payments/esewa/${encodeURIComponent(transactionUuid)}/status`,
  )
}
