export interface CategoryPayload {
  name: string
  description?: string | null
  image_url?: string | null
  sort_order: number
  is_active: boolean
}

export interface CategoryListParams {
  search?: string
  page?: number
  per_page?: number
  sort_by?: string
  sort_dir?: 'asc' | 'desc'
  is_active?: boolean
}
