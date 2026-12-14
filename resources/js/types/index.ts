export interface ApiEnvelope<T> {
  success: boolean
  message: string
  data: T
  meta?: PaginationMeta
  errors?: Record<string, string[]>
}

export interface PaginationMeta {
  current_page: number
  last_page: number
  per_page: number
  total: number
  from: number | null
  to: number | null
}

export interface Paginated<T> {
  data: T[]
  meta: PaginationMeta
}

export interface BranchSummary {
  id: number
  name: string
  code: string
  is_active: boolean
}

export interface TenantSummary {
  id: number
  uuid: string
  name: string
  slug: string
  logo_url?: string | null
  currency: string
  timezone: string
  status: 'pending' | 'active' | 'suspended' | 'cancelled'
  plan?: { id: number; name: string; slug: string } | null
}

export interface AuthUser {
  id: number
  name: string
  email: string
  phone?: string | null
  avatar_url?: string | null
  is_platform_admin: boolean
  tenant_id: number | null
  tenant?: TenantSummary | null
  branches: BranchSummary[]
  roles: string[]
  permissions: string[]
  active_branch_id: number | null
}

export interface LoginPayload {
  email: string
  password: string
  remember?: boolean
}

export interface AuthResponse {
  user: AuthUser
  token: string
}

export type SubscriptionStatus =
  | 'pending'
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'grace_period'
  | 'cancelled'
  | 'expired'
  | 'suspended'

export interface Restaurant {
  id: number
  uuid: string
  name: string
  slug: string
  owner_name: string
  owner_email: string
  phone: string | null
  address: string | null
  city: string | null
  country: string | null
  logo_url: string | null
  status: 'pending' | 'active' | 'suspended' | 'cancelled'
  branches_count?: number
  staff_count?: number
  subscription?: Subscription | null
  created_at: string
}

export interface PlanFeature {
  key: string
  label: string
  limit_value: number | null
  limit_type: 'unlimited' | 'number' | 'boolean'
}

export interface SubscriptionPlan {
  id: number
  name: string
  slug: string
  description: string | null
  monthly_price: number
  annual_price: number
  promo_monthly_price?: number | null
  promo_annual_price?: number | null
  promo_label?: string | null
  trial_days: number
  allow_trial?: boolean
  max_branches: number | null
  max_staff: number | null
  features: PlanFeature[] | string[]
  features_configured?: boolean
  is_active: boolean
  is_visible?: boolean
  is_archived?: boolean
  sort_order: number
  upgrade_policy?: string
  downgrade_policy?: string
  subscribers_count?: number
}

export interface Subscription {
  id: number
  tenant_id: number
  tenant?: TenantSummary
  plan: SubscriptionPlan
  status: SubscriptionStatus
  billing_cycle: 'monthly' | 'annual'
  starts_at: string
  ends_at: string
  trial_ends_at: string | null
  grace_ends_at?: string | null
  past_due_at?: string | null
  expired_at?: string | null
  suspended_at?: string | null
  cancelled_at: string | null
  cancel_reason?: string | null
  auto_renew?: boolean
  pending_plan_id?: number | null
  pending_plan?: SubscriptionPlan | null
  pending_billing_cycle?: 'monthly' | 'annual' | null
  pending_effective_at?: string | null
  last_renewed_at?: string | null
  amount: number
  currency: string
}

export interface PlatformPayment {
  id: number
  reference: string
  tenant: TenantSummary
  subscription_id: number | null
  invoice_id?: number | null
  invoice_number?: string | null
  amount: number
  refunded_amount?: number
  currency: string
  method: string
  gateway?: string | null
  gateway_reference?: string | null
  transaction_uuid?: string | null
  status: 'initiated' | 'pending' | 'paid' | 'failed' | 'cancelled' | 'expired' | 'refunded' | 'partially_refunded' | string
  failure_reason?: string | null
  paid_at: string | null
  created_at: string
}

export interface Branch {
  id: number
  tenant_id: number
  name: string
  code: string
  phone: string | null
  email: string | null
  address: string | null
  city: string | null
  opening_hours: string | null
  manager_name?: string | null
  is_active: boolean
  settings?: Record<string, unknown>
  created_at: string
}

export interface StaffMember {
  id: number
  name: string
  email: string
  phone: string | null
  avatar_url: string | null
  is_active: boolean
  roles: string[]
  branches: BranchSummary[]
  last_login_at: string | null
  created_at: string
}

export interface Role {
  id: number
  name: string
  slug: string
  description: string | null
  is_system: boolean
  users_count?: number
  permissions: string[]
}

export interface Category {
  id: number
  name: string
  slug: string
  description: string | null
  image_url: string | null
  sort_order: number
  is_active: boolean
  products_count?: number
}

export interface ModifierOption {
  id: number
  name: string
  price: number
  is_default?: boolean
  is_available?: boolean
}

export interface ProductModifier {
  id: number
  name: string
  type: 'single' | 'multiple'
  is_required: boolean
  min_select?: number
  max_select?: number
  options: ModifierOption[]
}

export interface ProductVariant {
  id: number
  name: string
  sku: string | null
  price: number
  cost_price: number
  is_default?: boolean
  is_available?: boolean
}

export interface Product {
  id: number
  category_id: number
  category?: Pick<Category, 'id' | 'name'>
  name: string
  sku: string | null
  barcode: string | null
  description: string | null
  image_url: string | null
  price: number
  cost_price: number
  tax_rate: number
  is_available: boolean
  track_stock: boolean
  preparation_time: number
  variants: ProductVariant[]
  modifiers: ProductModifier[]
  is_featured?: boolean
}

export interface DiningArea {
  id: number
  name: string
  description: string | null
  sort_order: number
  tables_count?: number
}

export type TableStatus = 'available' | 'occupied' | 'reserved' | 'cleaning'

export interface RestaurantTable {
  id: number
  dining_area_id: number
  number: string
  name: string | null
  capacity: number
  status: TableStatus
  waiter_name?: string | null
  active_order?: { id: number; order_number: string; total: number; status: string } | null
  qr_token?: string
}

export type OrderType = 'dine_in' | 'takeaway' | 'delivery' | 'qr'
export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'completed'
  | 'cancelled'
export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'refunded'

export interface OrderItemModifier {
  id: number
  name: string
  price: number
  quantity: number
}

export interface OrderItem {
  id: number
  product_id: number | null
  product_name: string
  image_url?: string | null
  variant_name: string | null
  quantity: number
  unit_price: number
  modifiers_total: number
  discount_amount: number
  tax_amount: number
  total: number
  notes: string | null
  status: 'pending' | 'preparing' | 'ready' | 'served'
  modifiers: OrderItemModifier[]
}

export interface Order {
  id: number
  order_number: string
  branch_id: number
  branch?: { id: number; name: string }
  table?: { id: number; number: string; name: string | null } | null
  type: OrderType
  status: OrderStatus
  payment_status: PaymentStatus
  customer?: { id: number; name: string; phone: string | null } | null
  waiter?: { id: number; name: string } | null
  subtotal: number
  discount_amount: number
  tax_amount: number
  service_charge: number
  total: number
  paid_amount: number
  notes: string | null
  tracking_token?: string | null
  items_count?: number
  items?: OrderItem[]
  created_at: string
  updated_at: string
}

export interface Customer {
  id: number
  name: string
  phone: string | null
  email: string | null
  address: string | null
  loyalty_points: number
  total_spent: number
  orders_count: number
  notes: string | null
  last_order_at: string | null
  created_at: string
}

export interface Ingredient {
  id: number
  name: string
  sku: string | null
  unit: string
  current_stock: number
  reorder_level: number
  cost_per_unit: number
  is_low_stock?: boolean
  category?: string | null
}

export interface Supplier {
  id: number
  name: string
  contact_person: string | null
  phone: string | null
  email: string | null
  address: string | null
  outstanding_balance: number
  is_active: boolean
  created_at: string
}

export interface Payment {
  id: number
  reference: string
  order?: { id: number; order_number: string } | null
  amount: number
  method: 'cash' | 'card' | 'esewa' | 'khalti' | 'fonepay' | 'bank_transfer' | 'other'
  status: 'pending' | 'paid' | 'failed' | 'refunded'
  paid_at: string | null
  created_at: string
}

export interface DashboardSummary {
  today_orders: number
  today_revenue: number
  average_order_value: number
  active_tables: number
  total_tables: number
  pending_kitchen_orders: number
  completed_orders: number
  cancelled_orders: number
  sales_change_percent: number
  orders_change_percent: number
}

export interface SalesPoint {
  label: string
  sales: number
  orders: number
}

export interface DashboardData {
  summary: DashboardSummary
  sales_overview: SalesPoint[]
  best_sellers: Array<{ id: number; name: string; image_url?: string | null; quantity: number; revenue: number }>
  recent_orders: Order[]
  recent_activities: Array<{ id: number; description: string; user_name: string; created_at: string }>
}

export interface NotificationItem {
  id: string
  type: string
  title: string
  message: string
  read_at: string | null
  created_at: string
  data?: Record<string, unknown>
}

export interface ReportSummary {
  label: string
  value: number
  change?: number
  format?: 'currency' | 'number' | 'percent'
}

export interface ChartPoint {
  label: string
  [key: string]: string | number
}
