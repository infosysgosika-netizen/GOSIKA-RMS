import { api, getPaginated, postData } from '@/lib/api/client'
import type {
  CashierShift,
  PaymentListResult,
  PaymentRow,
  RefundPayload,
  RefundResponse,
  ShiftListResult,
} from './types'

export const paymentsApi = {
  list: async (params?: object): Promise<PaymentListResult> => {
    const response = await api.get<PaymentListResult & { success: boolean }>('/payments', { params })
    return {
      data: response.data.data,
      meta: response.data.meta,
      summary: response.data.summary ?? response.data.meta?.summary,
    }
  },
  record: (payload: {
    order_id: number
    method: string
    amount: number
    reference?: string
  }) => postData<PaymentRow>('/payments', payload),
  refund: (id: number, payload: RefundPayload) =>
    postData<RefundResponse>(`/payments/${id}/refund`, payload),
}

export const shiftsApi = {
  list: async (params?: object): Promise<ShiftListResult> => {
    const response = await api.get<ShiftListResult & { success: boolean }>('/shifts', { params })
    return {
      data: response.data.data,
      meta: response.data.meta,
      summary: response.data.summary ?? response.data.meta?.summary,
    }
  },
  open: (openingFloat: number) =>
    postData<CashierShift>('/shifts', { opening_float: openingFloat }),
  close: (id: number, payload: { closing_count: number; notes?: string }) =>
    postData<CashierShift>(`/shifts/${id}/close`, payload),
  listPaginated: (params?: object) => getPaginated<CashierShift>('/shifts', params),
}
