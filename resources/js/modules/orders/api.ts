import { getData, getPaginated, postData } from '@/lib/api/client'
import type { Order, OrderStatus } from '@/types'
import type {
  OrderDetail,
  OrderListParams,
  SplitOrderPayload,
  TransferOrderPayload,
  UpdateOrderStatusPayload,
} from '@/modules/orders/types'

export const orderKeys = {
  all: ['orders'] as const,
  list: (params?: OrderListParams) => ['orders', 'list', params ?? {}] as const,
  detail: (id: number) => ['orders', 'detail', id] as const,
}

export const orderApi = {
  list: (params?: OrderListParams) => getPaginated<Order>('/orders', params),
  get: async (id: number): Promise<OrderDetail> => {
    const raw = await getData<OrderDetail | { order: OrderDetail }>(`/orders/${id}`)
    if (raw && typeof raw === 'object' && 'order' in raw) return raw.order
    return raw
  },
  changeStatus: (id: number, payload: UpdateOrderStatusPayload) =>
    postData<OrderDetail>(`/orders/${id}/status`, payload),
  cancel: (id: number, reason: string) => postData<OrderDetail>(`/orders/${id}/cancel`, { reason }),
  transfer: (id: number, payload: TransferOrderPayload) =>
    postData<OrderDetail>(`/orders/${id}/transfer`, payload),
  split: (id: number, payload: SplitOrderPayload) => postData<OrderDetail>(`/orders/${id}/split`, payload),
}

export type { OrderStatus }
