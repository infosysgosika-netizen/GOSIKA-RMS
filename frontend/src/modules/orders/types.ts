import type { Order, OrderItem, OrderStatus, OrderType, Payment, PaymentStatus } from '@/types'

export interface OrderStatusHistoryEntry {
  id?: number
  status?: OrderStatus
  from_status?: OrderStatus
  to_status?: OrderStatus
  note?: string | null
  user?: { id?: number; name: string } | null
  changed_by?: { id?: number; name: string } | null
  created_at: string
}

export interface OrderDetail extends Order {
  items: OrderItem[]
  status_history?: OrderStatusHistoryEntry[]
  payments?: Payment[]
}

export interface OrderListParams {
  search?: string
  status?: OrderStatus | 'all'
  type?: OrderType | 'all'
  payment_status?: PaymentStatus | 'all'
  from?: string
  to?: string
  page?: number
  per_page?: number
  sort_by?: string
  sort_dir?: 'asc' | 'desc'
}

export interface UpdateOrderStatusPayload {
  status: OrderStatus
  note?: string
}

export interface TransferOrderPayload {
  table_id: number
}

export interface SplitOrderItemPayload {
  item_id: number
  quantity: number
}

export interface SplitOrderPayload {
  items: SplitOrderItemPayload[]
  payments?: Array<{ method: string; amount: number; reference?: string }>
}

/** Forward-only operational transitions. Cancelling is handled by its own endpoint. */
export const ORDER_NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed'],
  confirmed: ['preparing'],
  preparing: ['ready'],
  ready: ['served'],
  served: ['completed'],
  completed: [],
  cancelled: [],
}

export const ORDER_STATUS_TABS: Array<{ value: OrderStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'ready', label: 'Ready' },
  { value: 'served', label: 'Served' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
]

export const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  dine_in: 'Dine in',
  takeaway: 'Takeaway',
  delivery: 'Delivery',
  qr: 'QR order',
}
