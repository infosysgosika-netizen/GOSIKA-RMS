import type { Product } from '@/types'

export interface ProductVariantPayload {
  id?: number
  name: string
  sku?: string | null
  price: number
  cost_price: number
  is_default?: boolean
  is_available?: boolean
}

export interface ModifierOptionPayload {
  id?: number
  name: string
  price: number
  is_default?: boolean
  is_available?: boolean
}

export interface ProductModifierPayload {
  id?: number
  name: string
  type: 'single' | 'multiple'
  is_required: boolean
  min_select?: number
  max_select?: number
  options: ModifierOptionPayload[]
}

export interface ProductPayload {
  name: string
  sku?: string | null
  barcode?: string | null
  category_id: number
  description?: string | null
  image_url?: string | null
  price: number
  cost_price: number
  tax_rate: number
  preparation_time: number
  is_available: boolean
  track_stock: boolean
  variants: ProductVariantPayload[]
  modifiers: ProductModifierPayload[]
}

export interface ProductListParams {
  search?: string
  category_id?: number | string
  is_available?: boolean
  page?: number
  per_page?: number
  sort_by?: string
  sort_dir?: 'asc' | 'desc'
}

export type ProductRecord = Product
