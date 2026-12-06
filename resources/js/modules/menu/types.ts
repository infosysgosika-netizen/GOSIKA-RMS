export type PublicOrderType = 'dine_in' | 'takeaway' | 'delivery'

export interface MenuVariant {
  id: number
  name: string
  price: number
  is_default: boolean
  is_available: boolean
}

export interface MenuModifierOption {
  id: number
  name: string
  price: number
  is_default: boolean
  is_available: boolean
}

export interface MenuModifierGroup {
  id: number
  name: string
  type: 'single' | 'multiple'
  is_required: boolean
  min_select: number
  max_select: number | null
  options: MenuModifierOption[]
}

export interface MenuProduct {
  id: number
  category_id: number
  name: string
  description: string | null
  image_url: string | null
  price: number
  is_available: boolean
  is_featured: boolean
  preparation_time: number | null
  variants: MenuVariant[]
  modifiers: MenuModifierGroup[]
}

export interface MenuCategory {
  id: number
  name: string
  description: string | null
  image_url: string | null
  products: MenuProduct[]
}

export interface PublicRestaurant {
  name: string
  slug: string
  logo_url: string | null
  cover_url: string | null
  description: string | null
  phone: string | null
  address: string | null
  currency: string
}

export interface PublicBranch {
  id: number | null
  name: string
  slug: string
  address: string | null
  phone: string | null
  opening_hours: string | null
}

export interface PublicTable {
  id: number | null
  number: string
  name: string | null
  label: string
}

export interface PaymentMethodOption {
  value: string
  label: string
}

export interface OrderingSettings {
  currency: string
  taxInclusive: boolean
  taxRate: number
  requirePhone: boolean
  paymentMethods: PaymentMethodOption[]
  esewaFlows?: Array<'epay' | 'intent'>
  allowDineIn: boolean
  allowTakeaway: boolean
  allowDelivery: boolean
  estimatedPrepMinutes: number | null
  serviceChargeRate: number
  minOrder: number | null
}

export interface PublicMenu {
  restaurant: PublicRestaurant
  branch: PublicBranch
  table: PublicTable | null
  tableInvalid: boolean
  categories: MenuCategory[]
  settings: OrderingSettings
}

export interface CartModifier {
  id: number
  name: string
  price: number
}

export interface CartItem {
  key: string
  productId: number
  productName: string
  imageUrl: string | null
  variantId: number | null
  variantName: string | null
  unitPrice: number
  quantity: number
  notes: string
  modifiers: CartModifier[]
}

export type CartDraft = Omit<CartItem, 'key'>

export interface CustomerDetails {
  name: string
  phone: string
  email: string
}

export interface PublicOrderItemPayload {
  product_id: number
  variant_id: number | null
  quantity: number
  notes: string | null
  modifiers: number[]
  modifier_ids: number[]
}

export interface PublicOrderPayload {
  restaurant: string
  branch: string
  table_token: string | null
  type: PublicOrderType
  items: PublicOrderItemPayload[]
  customer: { name: string; phone: string | null; email: string | null }
  notes: string | null
  payment_method: string
  payment_flow?: 'epay' | 'intent'
}

export interface PublicOrderResult {
  orderId: number | null
  orderNumber: string
  trackingToken: string | null
  status: string
  total: number | null
  estimatedReadyAt: string | null
  payment?: {
    flow: 'epay' | 'intent'
    transaction_uuid: string
    form_url?: string
    fields?: Record<string, string>
    deeplink?: string
    booking_id?: string
  }
}

export interface TrackingModifier {
  id: number
  name: string
  price: number
  quantity: number
}

export interface TrackingItem {
  id: number
  productName: string
  image_url: string | null
  variantName: string | null
  quantity: number
  unitPrice: number
  total: number
  notes: string | null
  modifiers: TrackingModifier[]
}

export interface OrderTracking {
  orderNumber: string
  status: string
  type: string
  total: number
  subtotal: number
  taxAmount: number
  serviceCharge: number
  discountAmount: number
  currency: string
  items: TrackingItem[]
  customerName: string | null
  placedAt: string | null
  confirmedAt: string | null
  preparingAt: string | null
  readyAt: string | null
  completedAt: string | null
  cancelledAt: string | null
  cancellationReason: string | null
  estimatedReadyAt: string | null
  restaurant: {
    name: string
    slug: string | null
    logo_url: string | null
    phone: string | null
  }
  branch: {
    name: string
    slug: string | null
    address: string | null
    phone: string | null
  }
}
