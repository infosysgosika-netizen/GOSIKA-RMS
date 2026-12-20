import { getData, postData } from '@/lib/api/client'

export interface WarehouseRow {
  id: number
  name: string
  code: string | null
  branch_id: number | null
  is_default?: boolean
}

export interface LocationStockRow {
  id: number
  warehouse_id: number
  warehouse_name: string
  product_id: number
  product_name: string
  product_sku: string | null
  product_barcode: string | null
  product_variant_id: number | null
  variant_name: string | null
  quantity_on_hand: number | string
  quantity_reserved: number | string
  min_stock: number | string | null
}

export interface Paginated<T> {
  data: T[]
  current_page: number
  last_page: number
  total: number
  per_page: number
}

export interface LedgerEntry {
  id: number
  entry_type: string
  reference_no: string | null
  description: string | null
  debit: number | string
  credit: number | string
  running_balance: number | string
  created_at: string
}

export interface LedgerResponse {
  customer_id?: number
  supplier_id?: number
  balance: number
  entries: LedgerEntry[]
}

export interface ExpenseRow {
  id: number
  category: string
  expense_date: string
  amount: number | string
  payment_method: string
  reference: string | null
  description: string | null
  status: string
}

export interface BrandRow {
  id: number
  name: string
  slug: string
  description: string | null
  is_active: boolean
}

export interface AttributeRow {
  id: number
  name: string
  code: string
  display_type: 'select' | 'color' | 'text'
  values: Array<{ id: number; value: string; code: string }>
}

export interface UnitConversionRow {
  id: number
  from_unit_code: string
  to_unit_code: string
  factor: number | string
}

export const coreOpsApi = {
  warehouses: () => getData<WarehouseRow[]>('/general-inventory/warehouses'),
  stockOverview: (page = 1) =>
    getData<Paginated<LocationStockRow>>('/general-inventory/stock', { page }),
  adjustStock: (payload: {
    warehouse_id?: number
    product_id: number
    product_variant_id?: number | null
    adjustment_type: 'increase' | 'decrease' | 'correction' | 'damaged' | 'expired' | 'opening'
    quantity_delta: number
    unit_cost?: number
    reason: string
  }) => postData<{ balance_after: number }>('/general-inventory/adjustments', payload),
  receivePurchase: (payload: {
    supplier_id: number
    warehouse_id?: number
    items: Array<{
      product_id: number
      product_variant_id?: number | null
      quantity: number
      unit_cost: number
    }>
  }) =>
    postData<{
      purchase_document_id: number
      document_no: string
      total_amount: number
      supplier_balance: number
    }>('/general-inventory/purchases/receive', payload),
  supplierLedger: (supplierId: number) =>
    getData<LedgerResponse>(`/general-inventory/suppliers/${supplierId}/ledger`),

  customerLedger: (customerId: number) =>
    getData<LedgerResponse>(`/ledgers/customers/${customerId}`),
  collectCustomerPayment: (
    customerId: number,
    payload: { amount: number; description?: string; reference_no?: string },
  ) => postData<{ customer_id: number; balance: number }>(`/ledgers/customers/${customerId}/payments`, payload),

  expenses: (page = 1) => getData<Paginated<ExpenseRow>>('/expenses', { page }),
  storeExpense: (payload: {
    category: string
    expense_date: string
    amount: number
    payment_method?: string
    reference?: string
    description?: string
  }) => postData<ExpenseRow>('/expenses', payload),

  brands: () => getData<BrandRow[]>('/catalog/brands'),
  storeBrand: (payload: { name: string; description?: string; is_active?: boolean }) =>
    postData<BrandRow>('/catalog/brands', payload),

  attributes: () => getData<AttributeRow[]>('/catalog/attributes'),
  storeAttribute: (payload: {
    name: string
    code?: string
    display_type?: 'select' | 'color' | 'text'
    values?: string[]
  }) => postData<AttributeRow>('/catalog/attributes', payload),

  unitConversions: () => getData<UnitConversionRow[]>('/catalog/unit-conversions'),
  storeUnitConversion: (payload: {
    from_unit_code: string
    to_unit_code: string
    factor: number
  }) => postData<UnitConversionRow>('/catalog/unit-conversions', payload),
}
