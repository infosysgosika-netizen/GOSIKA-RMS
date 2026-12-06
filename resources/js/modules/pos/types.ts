import type {
  Order,
  OrderType,
  Payment,
  Product,
  RestaurantTable,
} from '@/types'

export type PosPaymentMethod = Payment['method']

export const POS_PAYMENT_METHODS: Array<{ value: PosPaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'esewa', label: 'eSewa' },
  { value: 'khalti', label: 'Khalti' },
  { value: 'fonepay', label: 'Fonepay' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'other', label: 'Other' },
]

export function posPaymentMethodLabel(method: PosPaymentMethod | string): string {
  return POS_PAYMENT_METHODS.find((item) => item.value === method)?.label ?? 'Other'
}

/** Category as returned by `GET /pos/menu`, with its available products. */
export interface PosMenuCategory {
  id: number
  name: string
  slug?: string
  image_url?: string | null
  sort_order?: number
  products: Product[]
}

export interface PosMenuSettings {
  tax_inclusive?: boolean
  service_charge_rate?: number
  tax_rate?: number
  currency?: string
}

export interface PosMenuResponse {
  categories: PosMenuCategory[]
  settings?: PosMenuSettings
  /** Flat settings are also accepted by the normaliser. */
  tax_inclusive?: boolean
  service_charge_rate?: number
}

export interface CartModifier {
  optionId: number
  groupId: number
  groupName: string
  name: string
  price: number
  quantity?: number
}

export interface CartItem {
  /** Stable client-side key (also used by React). */
  key: string
  productId: number
  productName: string
  imageUrl?: string | null
  variantId?: number
  variantName?: string | null
  basePrice: number
  /** Base price plus selected modifier prices. */
  unitPrice: number
  quantity: number
  taxRate: number
  modifiers: CartModifier[]
  notes?: string
}

export type CartItemInput = Omit<CartItem, 'key'>

export type PosDiscountType = 'amount' | 'percent'

export interface CartDiscount {
  type: PosDiscountType
  value: number
}

export interface CartTotals {
  subtotal: number
  discount: number
  taxableBase: number
  tax: number
  serviceCharge: number
  total: number
  itemCount: number
}

export interface CreateOrderItemPayload {
  product_id: number
  variant_id?: number
  quantity: number
  modifier_option_ids?: number[]
  notes?: string
}

export interface CreateOrderPayload {
  type: OrderType
  table_id?: number
  customer_name?: string
  customer_phone?: string
  items: CreateOrderItemPayload[]
  notes?: string
}

export interface CheckoutPaymentInput {
  method: PosPaymentMethod
  amount: number
  reference?: string
}

export interface CheckoutPayload {
  payments: CheckoutPaymentInput[]
  discount?: number
  tip?: number
  notes?: string
}

export interface PosReceipt {
  number?: string
  order_number?: string
  issued_at?: string
  branch_name?: string
  cashier_name?: string
  restaurant?: string
  logo_url?: string | null
  show_logo?: boolean
  receipt_header?: string
  receipt_footer?: string
  qr_url?: string | null
  tracking_token?: string | null
  tracking_url?: string | null
  items?: Array<{
    name: string
    quantity: number
    total: number
    modifiers?: string[]
  }>
  [key: string]: unknown
}

export interface CheckoutResponse {
  order: Order
  payment?: Payment
  payments?: Payment[]
  receipt?: PosReceipt
}

export interface HeldOrder extends Order {
  is_held?: boolean
  held_at?: string | null
}

export interface StoredReceipt {
  order: Order
  receipt?: PosReceipt
  payments: Payment[]
  savedAt: string
}

export interface PosTablePickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tables: RestaurantTable[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  selectedTableId: number | null
  onSelect: (table: RestaurantTable) => void
}
