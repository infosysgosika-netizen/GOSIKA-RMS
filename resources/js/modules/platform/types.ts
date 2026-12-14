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
  recent_activities: PlatformActivity[]
  renewals: PlatformRenewal[]
}

/* -------------------------------------------------------------------------- */
/* Restaurants                                                                */
/* -------------------------------------------------------------------------- */

export interface PlatformRestaurant extends Restaurant {
  last_active_at?: string | null
  plan_name?: string | null
}

export interface CreateRestaurantPayload {
  name: string
  owner_name: string
  owner_email: string
  phone?: string
  city?: string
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
  description?: string
  monthly_price: number
  annual_price: number
  trial_days: number
  max_branches: number | null
  max_staff: number | null
  is_active: boolean
  sort_order?: number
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
  invoice_prefix: string
  auto_generate_invoices: boolean
  payment_terms_days: number
  accepted_methods: string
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
