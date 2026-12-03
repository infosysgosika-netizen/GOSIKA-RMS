import type { Customer, Order } from '@/types'

export interface CustomerPayload {
  name: string
  phone?: string | null
  email?: string | null
  address?: string | null
  notes?: string | null
}

export interface CustomerDetail extends Customer {
  orders?: Order[]
  recent_orders?: Order[]
  average_spend?: number
}

export interface CustomerListParams {
  search?: string
  page?: number
  per_page?: number
  sort_by?: string
  sort_dir?: 'asc' | 'desc'
}
