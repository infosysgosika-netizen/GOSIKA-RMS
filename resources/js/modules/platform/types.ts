import type {
  Branch,
  Order,
  PlanFeature,
  PlatformPayment,
  Restaurant,
  Subscription,
  SubscriptionPlan,
  TenantSummary,
} from '@/types'

export type { PlatformPayment }

export type PlatformRestaurantStatus = 'pending' | 'active' | 'suspended' | 'cancelled'
export type BillingCycle = 'monthly' | 'annual'

/* -------------------------------------------------------------------------- */
/* Dashboard                                                                  */
/* -------------------------------------------------------------------------- */

export interface PlatformDashboardSummary {
  total_restaurants: number
  active_subscriptions: number
  trial_accounts: number
  suspended_accounts: number
  monthly_recurring_revenue: number
  total_revenue: number
  active_restaurants?: number
  new_restaurants_this_month?: number
  revenue_change_percent?: number | null
  restaurants_change_percent?: number | null
  subscriptions_change_percent?: number | null
}

export interface PlanFeatureOption {
  key: string
  label: string
  description: string
}

export interface RestaurantFeatureAccess {
  plan_name: string | null
  overrides: Record<string, boolean>
  features: Array<PlanFeatureOption & {
    plan_enabled: boolean
    override: boolean | null
    enabled: boolean
  }>
}

export interface SeriesPoint {
  label?: string
  month?: string
  period?: string
  date?: string
  revenue?: number
  amount?: number
  value?: number
  restaurants?: number
  count?: number
  subscriptions?: number
}

export interface PlanDistributionDatum {
  plan?: string
  name?: string
  label?: string
  count?: number
  value?: number
  subscribers?: number
  revenue?: number
  color?: string
}

export interface PlatformActivity {
  id: number
  description?: string
  action?: string
  type?: string
  user_name?: string
  actor?: string
  created_at: string
}

export interface PlatformRenewal {
  id: number
  subscription_id?: number
  tenant?: TenantSummary | null
  tenant_name?: string
  restaurant_name?: string
  plan_name?: string
  plan?: { id: number; name: string; slug?: string } | null
  ends_at: string
  amount?: number
  currency?: string
}

export interface PlatformDashboard {
  summary: PlatformDashboardSummary
  revenue_trend: SeriesPoint[]
  plan_distribution: PlanDistributionDatum[]
  category_distribution?: Array<{ code: string; name: string; count: number; color: string }>
  recent_activities: PlatformActivity[]
  renewals: PlatformRenewal[]
}

/* -------------------------------------------------------------------------- */
/* Restaurants                                                                */
/* -------------------------------------------------------------------------- */

export interface PlatformRestaurant extends Restaurant {
  last_active_at?: string | null
  plan_name?: string | null
  business_type_code?: string
  business_type_name?: string
  enabled_modules_count?: number
}

export interface CreateRestaurantPayload {
  name: string
  owner_name: string
  owner_email: string
  phone?: string
  city?: string
  business_type_code?: string
  plan_id: number
  trial_days: number
}

export interface UpdateRestaurantPayload {
  name?: string
  owner_name?: string
  owner_email?: string
  phone?: string | null
  city?: string | null
  logo_url?: string | null
  status?: PlatformRestaurantStatus
}

export interface UsageMeterValue {
  used: number
  limit: number | null
}

export interface RestaurantUsage {
  branches?: UsageMeterValue
  staff?: UsageMeterValue
  storage?: UsageMeterValue
  orders_this_month?: number
  revenue_this_month?: number
}

export interface RestaurantInvoice {
  id: number
  number?: string
  reference?: string
  amount: number
  currency?: string
  status: 'paid' | 'pending' | 'failed' | 'refunded' | 'void' | string
  issued_at?: string
  created_at?: string
  paid_at?: string | null
}

export interface RestaurantDetail {
  restaurant: Restaurant
  branches: Branch[]
  subscription: Subscription | null
  subscription_history?: Subscription[]
  feature_access: RestaurantFeatureAccess
  invoices?: RestaurantInvoice[]
  usage?: RestaurantUsage
  recent_orders?: Order[]
}

export interface ImpersonateResponse {
  token?: string
  url?: string
  expires_at?: string
  message?: string
}

/* -------------------------------------------------------------------------- */
/* Subscriptions                                                              */
/* -------------------------------------------------------------------------- */

export interface SubscriptionSummary {
  total: number
  active: number
  trialing: number
  past_due: number
  cancelled: number
}

export interface ChangePlanPayload {
  plan_id: number
  billing_cycle: BillingCycle
}

export interface CreateSubscriptionPayload {
  tenant_id: number
  plan_id: number
  billing_cycle: BillingCycle
  starts_at: string
}

/* -------------------------------------------------------------------------- */
/* Plans                                                                      */
/* -------------------------------------------------------------------------- */

export type PlanFeatureLimitType = 'unlimited' | 'number' | 'boolean'

export interface PlanFeatureInput {
  key: string
  label: string
  limit_value: number | null
  limit_type: PlanFeatureLimitType
}

export interface PlanPayload {
  name: string
  business_type_code?: string | null
  description?: string
  monthly_price: number
  annual_price: number
  promo_monthly_price?: number | null
  promo_annual_price?: number | null
  promo_label?: string | null
  trial_days: number
  allow_trial?: boolean
  max_branches: number | null
  max_staff: number | null
  is_active: boolean
  is_visible?: boolean
  sort_order?: number
  upgrade_policy?: string
  downgrade_policy?: string
  features: PlanFeatureInput[]
}

/** Features may arrive as full objects or plain labels. */
export type PlanFeatureValue = PlanFeature | string
export type PlanWithFeatures = Omit<SubscriptionPlan, 'features'> & {
  features: PlanFeatureValue[]
}

/* -------------------------------------------------------------------------- */
/* Payments                                                                   */
/* -------------------------------------------------------------------------- */

export type PlatformPaymentMethod =
  | 'cash'
  | 'card'
  | 'esewa'
  | 'khalti'
  | 'fonepay'
  | 'bank_transfer'
  | 'other'

export interface PaymentSummary {
  collected: number
  pending: number
  refunded: number
}

export interface RefundPayload {
  amount: number
  reason: string
}

/* -------------------------------------------------------------------------- */
/* Analytics                                                                  */
/* -------------------------------------------------------------------------- */

export interface AnalyticsSummary {
  total_revenue?: number
  subscription_revenue?: number
  new_restaurants?: number
  active_restaurants?: number
  churn_rate?: number
  growth_percent?: number | null
  avg_revenue_per_restaurant?: number
  total_orders?: number
}

export interface TopRestaurant {
  id: number
  name: string
  slug?: string
  revenue?: number
  orders?: number
  plan?: string
  growth?: number
}

export interface PlatformAnalytics {
  summary: AnalyticsSummary
  growth: SeriesPoint[]
  revenue: SeriesPoint[]
  plan_distribution: PlanDistributionDatum[]
  top_restaurants: TopRestaurant[]
}

/* -------------------------------------------------------------------------- */
/* Support                                                                    */
/* -------------------------------------------------------------------------- */

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'
export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent'

export interface SupportReply {
  id: number
  body: string
  internal: boolean
  author?: { id: number; name: string; email?: string } | null
  author_name?: string
  created_at: string
}

export interface SupportTicket {
  id: number
  reference?: string
  subject: string
  body?: string
  status: TicketStatus
  priority: TicketPriority
  tenant?: TenantSummary | null
  restaurant_name?: string
  requester_name?: string
  requester_email?: string
  assignee?: { id: number; name: string; email?: string } | null
  assignee_name?: string
  replies?: SupportReply[]
  created_at: string
  updated_at?: string
}

export interface CreateTicketPayload {
  subject: string
  body: string
  priority: TicketPriority
  tenant_id?: number
}

export interface UpdateTicketPayload {
  status?: TicketStatus
  priority?: TicketPriority
  assignee_id?: number | null
}

export interface TicketReplyPayload {
  body: string
  internal: boolean
}

/* -------------------------------------------------------------------------- */
/* Settings                                                                   */
/* -------------------------------------------------------------------------- */

export interface CompanySettings {
  name: string
  legal_name?: string
  email: string
  logo_url?: string | null
  phone?: string
  website?: string
  address?: string
  city?: string
  country?: string
  tax_number?: string
  pan_vat?: string
}

export interface PlatformBranding {
  logo_url: string | null
}

export interface SubscriptionDefaultsSettings {
  trial_days: number
  grace_period_days: number
  billing_cycle: BillingCycle
  currency: string
  auto_renew: boolean
  prorate_upgrades: boolean
  email_reminder_days: number[]
  expiry_access_policy?: 'read_only' | 'suspend' | 'grace_then_suspend' | 'restrict_all' | 'grace_full' | string
  upgrade_policy?: 'prorate' | 'immediate' | 'end_of_period' | string
  downgrade_policy?: 'end_of_period' | 'immediate' | string
  default_upgrade_policy?: string
  default_downgrade_policy?: string
}

export interface EmailSettings {
  from_name: string
  from_email: string
  reply_to: string
  smtp_host: string
  smtp_port: number
  smtp_username: string
  smtp_password: string
  smtp_password_configured: boolean
  smtp_password_source: 'platform' | 'environment' | null
  clear_smtp_password: boolean
  encryption: 'tls' | 'ssl' | 'none'
}

export interface EmailTemplateSettings {
  label: string
  subject: string
  heading: string
  body: string
  action_label: string
}

export interface EmailTemplatesSettings {
  owner_setup: EmailTemplateSettings
  password_reset: EmailTemplateSettings
  subscription_expiring: EmailTemplateSettings
  subscription_expired: EmailTemplateSettings
  order_receipt: EmailTemplateSettings
}

export interface PaymentsSettings {
  currency: string
  tax_percent: number
  tax_registration_number?: string
  invoice_prefix: string
  invoice_number_format?: string
  auto_generate_invoices: boolean
  payment_terms_days: number
  accepted_methods: string
  invoice_terms?: string
}

export interface NotificationSettings {
  new_restaurant: boolean
  subscription_renewal: boolean
  payment_received: boolean
  payment_failed: boolean
  ticket_created: boolean
  weekly_digest: boolean
}

export interface PlatformSettings {
  company: CompanySettings
  subscription_defaults: SubscriptionDefaultsSettings
  email: EmailSettings
  email_templates: EmailTemplatesSettings
  payments: PaymentsSettings
  notifications: NotificationSettings
}

/* -------------------------------------------------------------------------- */
/* Audit logs                                                                 */
/* -------------------------------------------------------------------------- */

export interface AuditLog {
  id: number
  action: string
  description?: string | null
  user?: { id: number; name: string; email?: string } | null
  user_name?: string
  user_id?: number | null
  entity_type?: string | null
  entity_id?: number | string | null
  ip_address?: string | null
  user_agent?: string | null
  metadata?: Record<string, unknown> | null
  created_at: string
}

export interface AuditLogUserOption {
  id: number
  name: string
  email?: string
}

/* -------------------------------------------------------------------------- */
/* Platform Billing                                                           */
/* -------------------------------------------------------------------------- */

export interface PlatformInvoice {
  id: number
  number?: string
  invoice_number: string
  tenant_id?: number
  tenant?: (TenantSummary & { email?: string }) | null
  subscription_id?: number | null
  plan?: { id: number; name: string; slug?: string } | null
  plan_name?: string | null
  type: string
  status: string
  payment_status?: string
  billing_cycle?: BillingCycle | string | null
  subtotal: number
  proration_credit: number
  discount_amount: number
  tax_amount: number
  total: number
  amount_paid: number
  balance_due: number
  currency: string
  issued_at: string | null
  due_at: string | null
  paid_at: string | null
  cancelled_at?: string | null
  cancel_reason?: string | null
  period_start?: string | null
  period_end?: string | null
  notes?: string | null
  terms?: string | null
  created_at?: string
}

export interface PlatformInvoiceItem {
  id?: number | string
  description: string
  item_type?: string
  quantity: number
  unit_price: number
  amount: number
  meta?: Record<string, unknown> | null
}

export interface PlatformCreditNote {
  id: number
  number?: string
  credit_note_number?: string
  amount: number
  currency: string
  reason: string
  status: string
  issued_at: string
  issued_by?: { id: number; name: string } | null
}

export interface PlatformInvoiceParty {
  tenant_id?: number
  tenant_name?: string
  tenant_slug?: string
  name: string
  legal_name?: string | null
  contact_name?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  city?: string | null
  country?: string | null
  tax_number?: string | null
  tax_id?: string | null
  logo_url?: string | null
  website?: string | null
}

export interface PlatformInvoiceDetailResponse {
  invoice: PlatformInvoice & {
    amount?: number
    created_by?: { id: number; name: string; email?: string } | null
  }
  issuer: PlatformInvoiceParty
  bill_to: PlatformInvoiceParty
  subscription?: {
    id: number
    status: string
    billing_cycle: string
    plan_name?: string | null
    starts_at?: string | null
    ends_at?: string | null
  } | null
  items: PlatformInvoiceItem[]
  payments: PlatformPaymentDetail[]
  credit_notes: PlatformCreditNote[]
  audit_logs: Array<{
    id: number
    action: string
    description?: string | null
    meta?: Record<string, unknown> | null
    metadata?: Record<string, unknown> | null
    created_at: string
  }>
}

export interface PlatformPaymentDetail {
  id: number
  reference: string
  transaction_id?: string | null
  transaction_uuid?: string | null
  tenant_id?: number
  tenant: (TenantSummary & { email?: string }) | null
  subscription_id: number | null
  invoice_id?: number | null
  subscription_invoice_id?: number | null
  invoice_number?: string | null
  amount: number
  refunded_amount?: number
  currency: string
  method: PlatformPaymentMethod | string
  gateway?: string | null
  gateway_reference?: string | null
  status: string
  failure_reason?: string | null
  paid_at: string | null
  payment_date?: string | null
  refunded_at?: string | null
  notes?: string | null
  recorded_by?: { id: number; name: string } | null
  verified_by?: { id: number; name: string } | null
  invoice?: PlatformInvoice | null
  created_at: string
}

export interface EsewaAttemptRecord {
  id: number
  attempt_number: number
  transaction_uuid: string
  status: string
  gateway_reference?: string | null
  response_payload?: Record<string, unknown> | null
  error_message?: string | null
  created_at: string
  updated_at?: string
}

export interface EsewaTransactionRecord {
  id: number
  transaction_uuid: string
  gateway?: string
  gateway_flow?: string
  expected_amount: number
  currency: string
  status: string
  gateway_reference?: string | null
  verified_at?: string | null
  gateway_response?: Record<string, unknown> | null
  raw_response?: Record<string, unknown> | null
  response_payload?: Record<string, unknown> | null
  attempts?: EsewaAttemptRecord[]
  created_at: string
}

export interface PlatformPaymentFullDetail {
  payment: PlatformPaymentDetail
  tenant?: (TenantSummary & { owner_email?: string; owner_name?: string }) | null
  invoice?: PlatformInvoice | null
  subscription?: Subscription | null
  esewa_transaction?: EsewaTransactionRecord | null
  gateway_transaction?: EsewaTransactionRecord | null
  gateway_response?: Record<string, unknown> | null
  meta?: Record<string, unknown> | null
  audit_logs?: Array<AuditLog & { actor?: string | null }>
}

export interface PlatformBillingDashboardMetrics {
  total_revenue: number
  monthly_revenue: number
  outstanding_amount: number
  active_subscriptions: number
  past_due_subscriptions: number
  failed_payments: number
  total_invoices?: number
  paid_invoices?: number
  unpaid_invoices?: number
  overdue_invoices?: number
  currency?: string
}

export interface PlatformBillingDashboard {
  metrics: PlatformBillingDashboardMetrics
  charts: {
    revenue_by_month: Array<{ month: string; revenue: number }>
    revenue_by_plan: Array<{ plan: string; revenue: number }>
    subscriptions_over_time: Array<{ month: string; count: number }>
    renewals_vs_new: { renewals: number; new: number }
    upgrades_vs_downgrades: { upgrades: number; downgrades: number }
    payment_status_breakdown: Array<{ status: string; count: number; total: number }>
  }
}

export type BillingReportType =
  | 'revenue'
  | 'invoice'
  | 'payment'
  | 'outstanding'
  | 'subscription'
  | 'renewal'
  | 'plan_distribution'
  | 'upgrade_downgrade'
  | 'refund'
  | 'failed_payments'

export interface BillingReportData {
  type: BillingReportType | string
  count: number
  rows: Array<Record<string, unknown>>
}

export interface ManualInvoiceLineItemPayload {
  description: string
  quantity: number
  unit_price: number
  item_type?: string
}

export interface ManualInvoicePayload {
  tenant_id: number
  subscription_id?: number | null
  subscription_plan_id?: number | null
  type?: 'subscription' | 'manual' | 'addon' | 'adjustment' | 'setup' | string
  billing_cycle?: BillingCycle
  issued_at?: string
  due_at?: string
  discount_amount?: number
  tax_percent?: number
  currency?: string
  notes?: string
  terms?: string
  items: ManualInvoiceLineItemPayload[]
}

export interface OfflinePaymentPayload {
  amount: number
  method: PlatformPaymentMethod | string
  gateway?: string
  gateway_reference?: string
  payment_date?: string
  notes?: string
}

export interface CreditNotePayload {
  amount: number
  reason: string
}

export interface ExtendSubscriptionPayload {
  days?: number
  ends_at?: string
  reason?: string
}

export interface SubscriptionHistoryEntry {
  id: number
  change_type: string
  from_plan?: { id: number; name: string } | null
  to_plan?: { id: number; name: string } | null
  billing_cycle: string
  previous_amount?: number | null
  new_amount: number
  currency: string
  effective_at: string
  period_start?: string | null
  period_end?: string | null
  reason?: string | null
  invoice?: { id: number; number: string; status: string; total: number } | null
  actor?: { id: number; name: string } | null
  created_at?: string
}

export interface SubscriptionDetail {
  subscription: Subscription
  tenant?: (TenantSummary & {
    owner_name?: string
    owner_email?: string
    billing_email?: string | null
    phone?: string | null
    billing_phone?: string | null
    address?: string | null
    city?: string | null
    branches_count?: number
    staff_count?: number
    created_at?: string | null
  }) | null
  usage?: RestaurantUsage & {
    branches_used?: number
    branches_limit?: number | null
    staff_used?: number
    staff_limit?: number | null
  }
  histories?: SubscriptionHistoryEntry[]
  history?: SubscriptionHistoryEntry[]
  invoices?: PlatformInvoice[]
  payments?: PlatformPaymentDetail[]
  audit_logs?: AuditLog[]
}
