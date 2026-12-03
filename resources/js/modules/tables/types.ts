import type { DiningArea, RestaurantTable, TableStatus } from '@/types'

export interface DiningAreaPayload {
  name: string
  description?: string | null
  sort_order: number
}

export type DiningAreaRecord = DiningArea & {
  tables_count?: number
}

export interface TableRecord extends RestaurantTable {
  /** Optional absolute link returned by the API when the server already resolves slugs. */
  qr_url?: string | null
  dining_area?: { id: number; name: string } | null
}

export interface TablePayload {
  dining_area_id: number
  number: string
  name?: string | null
  capacity: number
  status: TableStatus
}

export interface TableListParams {
  dining_area_id?: number
  status?: TableStatus
  search?: string
  page?: number
  per_page?: number
}
