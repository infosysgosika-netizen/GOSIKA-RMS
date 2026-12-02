import type { Order, OrderItem, OrderStatus } from '@/types'

export type KitchenColumnKey = 'new' | 'preparing' | 'ready'

export interface KitchenTicketItem extends OrderItem {
  /** Optional kitchen station routing, e.g. kitchen | bar | grill. */
  station?: string | null
  completed_at?: string | null
  is_completed?: boolean
}

export interface KitchenTicket extends Omit<Order, 'items' | 'status'> {
  status: OrderStatus
  items: KitchenTicketItem[]
  accepted_at?: string | null
  started_at?: string | null
  preparing_at?: string | null
  ready_at?: string | null
  served_at?: string | null
  elapsed_seconds?: number | null
  priority?: string | null
}

export interface KitchenColumns {
  new: KitchenTicket[]
  preparing: KitchenTicket[]
  ready: KitchenTicket[]
}

export interface KitchenData {
  tickets: KitchenTicket[]
  columns: KitchenColumns
  averagePrepMinutes: number | null
}

export interface KitchenItemCompletePayload {
  orderId: number
  itemId: number
}
