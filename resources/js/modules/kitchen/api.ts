import { getData, postData } from '@/lib/api/client'
import type { OrderItemModifier, OrderStatus, OrderType } from '@/types'
import type {
  KitchenColumnKey,
  KitchenColumns,
  KitchenData,
  KitchenTicket,
  KitchenTicketItem,
} from './types'

export const kitchenKeys = {
  all: ['kitchen'] as const,
  orders: () => [...kitchenKeys.all, 'orders'] as const,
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
  if (value === 1 || value === '1') return true
  if (value === 0 || value === '0') return false
  return null
}

function normalizeStatus(value: unknown, fallback: OrderStatus = 'pending'): OrderStatus {
  const raw = typeof value === 'string' ? value.toLowerCase() : ''
  switch (raw) {
    case 'pending':
    case 'new':
      return 'pending'
    case 'confirmed':
    case 'accepted':
      return 'confirmed'
    case 'preparing':
    case 'in_progress':
      return 'preparing'
    case 'ready':
      return 'ready'
    case 'served':
      return 'served'
    case 'completed':
      return 'completed'
    case 'cancelled':
    case 'canceled':
      return 'cancelled'
    default:
      return fallback
  }
}

function normalizeType(value: unknown): OrderType {
  const raw = typeof value === 'string' ? value.toLowerCase().replace(/[\s-]+/g, '_') : ''
  if (raw === 'takeaway' || raw === 'take_away' || raw === 'pickup') return 'takeaway'
  if (raw === 'delivery') return 'delivery'
  if (raw === 'qr' || raw === 'qr_order' || raw === 'online') return 'qr'
  return 'dine_in'
}

function normalizeModifiers(value: unknown): OrderItemModifier[] {
  return asArray(value).map((entry, index) => {
    if (typeof entry === 'string') {
      return { id: index + 1, name: entry, price: 0, quantity: 1 }
    }
    const record = asRecord(entry) ?? {}
    return {
      id: num(record.id, index + 1),
      name: str(record.name) ?? str(record.option_name) ?? 'Modifier',
      price: num(record.price),
      quantity: Math.max(1, num(record.quantity, 1)),
    }
  })
}

function normalizeItem(value: unknown, index: number): KitchenTicketItem {
  const record = asRecord(value) ?? {}
  const quantity = Math.max(1, num(record.quantity, 1))
  const unitPrice = num(record.unit_price ?? record.price)
  const completedFlag = bool(record.is_completed ?? record.completed)
  const rawStatus = normalizeStatus(
    record.status,
    completedFlag || str(record.completed_at) ? 'ready' : 'pending',
  )
  const status: KitchenTicketItem['status'] =
    rawStatus === 'preparing' || rawStatus === 'ready' || rawStatus === 'served'
      ? rawStatus
      : rawStatus === 'completed'
        ? 'ready'
        : 'pending'
  const stationRaw = record.station ?? record.station_name ?? record.kitchen_station
  const stationRecord = asRecord(stationRaw)

  return {
    id: num(record.id, index + 1),
    product_id: record.product_id == null ? null : num(record.product_id),
    product_name:
      str(record.product_name) ?? str(record.name) ?? str(record.title) ?? `Item ${index + 1}`,
    image_url: str(record.image_url),
    variant_name: str(record.variant_name),
    quantity,
    unit_price: unitPrice,
    modifiers_total: num(record.modifiers_total),
    discount_amount: num(record.discount_amount),
    tax_amount: num(record.tax_amount),
    total: num(record.total, unitPrice * quantity),
    notes: str(record.notes) ?? str(record.special_instructions),
    status,
    modifiers: normalizeModifiers(record.modifiers),
    station:
      str(stationRecord?.name) ??
      str(stationRaw) ??
      str(record.department) ??
      str(record.section),
    completed_at: str(record.completed_at),
    is_completed: completedFlag ?? undefined,
  }
}

function normalizeTicket(value: unknown, fallbackStatus: OrderStatus): KitchenTicket | null {
  const record = asRecord(value)
  if (!record) return null

  const id = num(record.id)
  if (!id) return null

  const itemsSource = asArray(record.items).length
    ? asArray(record.items)
    : asArray(record.order_items)
  const items = itemsSource.map(normalizeItem)

  const tableRecord = asRecord(record.table)
  const tableNumber =
    str(tableRecord?.number) ?? str(record.table_number) ?? str(record.table_label) ?? str(record.table_name)
  const tableName = str(tableRecord?.name)
  const tableId = tableRecord?.id == null ? null : num(tableRecord.id)
  const customerRecord = asRecord(record.customer)
  const waiterRecord = asRecord(record.waiter)
  const waiterName =
    str(waiterRecord?.name) ?? (typeof record.waiter === 'string' ? record.waiter : null)

  const createdAt = str(record.created_at) ?? new Date().toISOString()

  return {
    id,
    order_number: str(record.order_number) ?? str(record.number) ?? `#${id}`,
    branch_id: num(record.branch_id),
    branch: (() => {
      const branch = asRecord(record.branch)
      if (!branch) return undefined
      return { id: num(branch.id), name: str(branch.name) ?? '' }
    })(),
    table:
      tableNumber || tableName || tableId
        ? {
            id: tableId ?? 0,
            number: tableNumber ?? tableName ?? '',
            name: tableName,
          }
        : null,
    type: normalizeType(record.type),
    status: normalizeStatus(record.status, fallbackStatus),
    payment_status:
      (typeof record.payment_status === 'string'
        ? record.payment_status
        : 'unpaid') as KitchenTicket['payment_status'],
    customer: customerRecord
      ? {
          id: num(customerRecord.id),
          name: str(customerRecord.name) ?? 'Guest',
          phone: str(customerRecord.phone),
        }
      : null,
    waiter: waiterName
      ? { id: waiterRecord ? num(waiterRecord.id) : 0, name: waiterName }
      : null,
    subtotal: num(record.subtotal),
    discount_amount: num(record.discount_amount),
    tax_amount: num(record.tax_amount),
    service_charge: num(record.service_charge),
    total: num(record.total),
    paid_amount: num(record.paid_amount),
    notes: str(record.notes) ?? str(record.special_instructions),
    items_count: num(record.items_count, items.length),
    items,
    created_at: createdAt,
    updated_at: str(record.updated_at) ?? createdAt,
    accepted_at: str(record.accepted_at),
    started_at: str(record.started_at),
    preparing_at: str(record.preparing_at),
    ready_at: str(record.ready_at),
    served_at: str(record.served_at),
    elapsed_seconds: numOrNull(record.elapsed_seconds),
    priority: str(record.priority),
  }
}

function statusFromGroupKey(key: string): OrderStatus {
  switch (key) {
    case 'new':
    case 'pending':
      return 'pending'
    case 'accepted':
    case 'confirmed':
      return 'confirmed'
    case 'preparing':
      return 'preparing'
    case 'ready':
      return 'ready'
    case 'served':
      return 'served'
    case 'completed':
      return 'completed'
    case 'cancelled':
    case 'canceled':
      return 'cancelled'
    default:
      return 'pending'
  }
}

const GROUP_KEYS = [
  'new',
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'served',
  'completed',
  'cancelled',
] as const

function collectRawTickets(
  source: unknown,
  fallbackStatus: OrderStatus | null,
  out: Array<{ value: unknown; fallback: OrderStatus }>,
  depth = 0,
) {
  if (depth > 4) return

  if (Array.isArray(source)) {
    source.forEach((value) => out.push({ value, fallback: fallbackStatus ?? 'pending' }))
    return
  }

  const record = asRecord(source)
  if (!record) return

  const flat =
    asArray(record.tickets).length > 0
      ? asArray(record.tickets)
      : asArray(record.orders).length > 0
        ? asArray(record.orders)
        : asArray(record.data).length > 0
          ? asArray(record.data)
          : asArray(record.items).length > 0 && asArray(record.items)[0] && asRecord(asArray(record.items)[0])?.order_number
            ? asArray(record.items)
            : []

  if (flat.length) {
    flat.forEach((value) => out.push({ value, fallback: fallbackStatus ?? 'pending' }))
    return
  }

  // Grouped containers: { new: [], preparing: [] } or { orders: { new: [] } }
  for (const key of ['orders', 'grouped', 'columns', 'data'] as const) {
    const nested = asRecord(record[key])
    if (nested) collectRawTickets(nested, fallbackStatus, out, depth + 1)
  }

  for (const key of GROUP_KEYS) {
    const bucket = record[key]
    if (!bucket) continue
    if (Array.isArray(bucket)) {
      bucket.forEach((value) => out.push({ value, fallback: statusFromGroupKey(key) }))
    } else {
      const nested = asRecord(bucket)
      if (nested) {
        collectRawTickets(nested, statusFromGroupKey(key), out, depth + 1)
        const nestedOrders = asArray(nested.orders)
        nestedOrders.forEach((value) =>
          out.push({ value, fallback: statusFromGroupKey(key) }),
        )
      }
    }
  }
}

function averagePrepMinutes(source: unknown): number | null {
  const record = asRecord(source)
  if (!record) return null
  const summary = asRecord(record.summary) ?? asRecord(record.meta) ?? {}

  const seconds = numOrNull(
    record.average_prep_seconds ??
      record.avg_prep_seconds ??
      summary.average_prep_seconds ??
      summary.avg_prep_seconds,
  )
  if (seconds !== null) return Math.max(0, seconds / 60)

  const minutes = numOrNull(
    record.average_prep_minutes ??
      record.average_prep_time ??
      record.avg_prep_time ??
      record.avg_prep_minutes ??
      summary.average_prep_minutes ??
      summary.average_prep_time ??
      summary.avg_prep_time,
  )
  if (minutes !== null) return Math.max(0, minutes)

  return null
}

function bucketFor(status: OrderStatus): KitchenColumnKey | null {
  if (status === 'preparing') return 'preparing'
  if (status === 'ready' || status === 'served') return 'ready'
  if (status === 'completed' || status === 'cancelled') return null
  return 'new'
}

export function normalizeKitchenOrders(payload: unknown): KitchenData {
  const raw: Array<{ value: unknown; fallback: OrderStatus }> = []
  collectRawTickets(payload, null, raw)

  const columns: KitchenColumns = { new: [], preparing: [], ready: [] }
  const seen = new Set<number>()

  for (const entry of raw) {
    const ticket = normalizeTicket(entry.value, entry.fallback)
    if (!ticket || seen.has(ticket.id)) continue
    seen.add(ticket.id)
    const bucket = bucketFor(ticket.status)
    if (bucket) columns[bucket].push(ticket)
  }

  const byCreatedAt = (a: KitchenTicket, b: KitchenTicket) =>
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  columns.new.sort(byCreatedAt)
  columns.preparing.sort(byCreatedAt)
  columns.ready.sort(byCreatedAt)

  return {
    tickets: [...columns.new, ...columns.preparing, ...columns.ready],
    columns,
    averagePrepMinutes: averagePrepMinutes(payload),
  }
}

export async function fetchKitchenOrders(): Promise<KitchenData> {
  const payload = await getData<unknown>('/kitchen/orders')
  return normalizeKitchenOrders(payload)
}

export function acceptKitchenOrder(orderId: number) {
  return postData<unknown>(`/kitchen/orders/${orderId}/accept`)
}

export function startKitchenOrder(orderId: number) {
  return postData<unknown>(`/kitchen/orders/${orderId}/start`)
}

export function readyKitchenOrder(orderId: number) {
  return postData<unknown>(`/kitchen/orders/${orderId}/ready`)
}

export function completeKitchenItem(orderId: number, itemId: number) {
  return postData<unknown>(`/kitchen/orders/${orderId}/items/${itemId}/complete`)
}
