import { getData, getPaginated, patchData, postData } from '@/lib/api/client'
import type { Customer, Order } from '@/types'
import type { CustomerDetail, CustomerListParams, CustomerPayload } from '@/modules/customers/types'

export const customerKeys = {
  all: ['customers'] as const,
  list: (params?: CustomerListParams) => ['customers', 'list', params ?? {}] as const,
  detail: (id: number) => ['customers', 'detail', id] as const,
}

export const customerApi = {
  list: (params?: CustomerListParams) => getPaginated<Customer>('/customers', params),
  get: async (id: number): Promise<CustomerDetail> => {
    const raw = await getData<
      CustomerDetail | { customer: Customer; orders?: Order[]; recent_orders?: Order[] }
    >(`/customers/${id}`)
    if (raw && typeof raw === 'object' && 'customer' in raw) {
      return { ...raw.customer, orders: raw.orders, recent_orders: raw.recent_orders }
    }
    return raw
  },
  create: (payload: CustomerPayload) => postData<Customer>('/customers', payload),
  update: (id: number, payload: Partial<CustomerPayload>) =>
    patchData<Customer>(`/customers/${id}`, payload),
}
