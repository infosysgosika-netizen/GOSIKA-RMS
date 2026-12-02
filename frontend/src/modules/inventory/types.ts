export interface UnitOption {
  id: number
  name: string
  abbreviation: string
}

export interface IngredientPayload {
  name: string
  sku?: string
  unit: string
  reorder_level: number
  cost_per_unit: number
  is_active?: boolean
}

export interface StockAdjustmentPayload {
  ingredient_id: number
  quantity: number
  notes: string
  type?: 'adjustment' | 'opening'
}

export interface StockTransferPayload {
  ingredient_id: number
  to_branch_id: number
  quantity: number
  notes?: string
}

export interface RecipeItemRow {
  id?: number
  ingredient_id: number
  ingredient_name?: string
  quantity: number
  unit: string
}

export interface RecipeRecord {
  id: number
  product_id: number
  product?: { id: number; name: string } | null
  name: string
  yield_quantity: number
  instructions: string | null
  version: number
  is_active: boolean
  items: RecipeItemRow[]
}

export interface RecipePayload {
  product_id: number
  name: string
  yield_quantity: number
  instructions?: string
  items: Array<{ ingredient_id: number; quantity: number; unit: string }>
}

export interface SupplierPayload {
  name: string
  contact_person?: string
  phone?: string
  email?: string
  address?: string
  payment_terms?: string
  is_active?: boolean
}

export interface PurchaseOrderItemRecord {
  id: number
  ingredient_id: number
  ingredient?: { id: number; name: string; unit: string } | null
  quantity: number
  unit_cost: number
  received_quantity: number
}

export interface PurchaseOrderRecord {
  id: number
  number: string
  branch?: { id: number; name: string } | null
  supplier?: { id: number; name: string } | null
  status: 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled'
  ordered_at: string | null
  expected_at: string | null
  received_at: string | null
  subtotal: number
  tax_amount: number
  total: number
  notes: string | null
  items: PurchaseOrderItemRecord[]
}

export interface PurchaseOrderPayload {
  supplier_id: number
  expected_at?: string
  notes?: string
  items: Array<{ ingredient_id: number; quantity: number; unit_cost: number }>
}

export interface StockMovementRecord {
  id: number
  ingredient?: { id: number; name: string; unit: string } | null
  branch?: { id: number; name: string } | null
  type: string
  quantity: number
  unit_cost: number | null
  notes: string | null
  created_by_name?: string | null
  created_at: string
}

export interface WastageRecordItem {
  id: number
  ingredient?: { id: number; name: string; unit: string } | null
  branch?: { id: number; name: string } | null
  quantity: number
  reason: string
  cost: number
  recorded_by_name?: string | null
  created_at: string
}

export interface WastagePayload {
  ingredient_id: number
  quantity: number
  reason: string
}
