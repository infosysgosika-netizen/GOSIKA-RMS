import type { Branch } from '@/types'

export interface BranchFormValues {
  name: string
  code: string
  phone: string
  email: string
  address: string
  city: string
  opening_hours: string
  is_active: boolean
}

export interface BranchListParams {
  search?: string
  page?: number
  per_page?: number
}
