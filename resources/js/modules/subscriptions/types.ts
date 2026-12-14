import type { Subscription, SubscriptionPlan } from '@/types'

export interface BillingUsage {
  branches_used?: number
  branches_limit?: number | null
  staff_used?: number
  staff_limit?: number | null
}

export interface BillingInvoice {
  id: number | string
  invoice_number?: string
  reference?: string
  amount: number
  currency?: string
  status: string
  issued_at?: string
  paid_at?: string | null
  due_at?: string | null
  download_url?: string | null
  period_start?: string
  period_end?: string
}

export interface BillingResponse {
  subscription: Subscription | null
  plans: SubscriptionPlan[]
  invoices: BillingInvoice[]
  usage?: BillingUsage
}

export interface ChangePlanPayload {
  plan_id: number
  billing_cycle: 'monthly' | 'annual'
}

export interface InvoicePaymentStart {
  invoice: {
    id: number
    invoice_number: string
    amount?: number
    currency?: string
    status?: string
    proration_credit?: number
  }
  payment: {
    form_url: string
    fields: Record<string, string>
    transaction_uuid: string
  } | null
}

export type PlanChangeType = 'upgrade' | 'downgrade' | 'renewal' | 'same'

export interface PlanChangePreview {
  current_plan: SubscriptionPlan | null
  target_plan: SubscriptionPlan
  change_type: PlanChangeType
  billing_cycle: 'monthly' | 'annual'
  remaining_days: number
  cycle_days: number
  list_price: number
  proration_credit: number
  discount_amount: number
  tax_amount: number
  total_payable: number
  effective_at: string
  renewal_date: string
  limit_warnings: string[]
  requires_payment: boolean
  currency?: string
  tax_rate?: number
  proration_formula?: string
}

export interface BillingPartyInfo {
  name: string
  legal_name?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  city?: string | null
  country?: string | null
  tax_id?: string | null
  logo_url?: string | null
  website?: string | null
}

export interface BillingInvoiceLineItem {
  id?: number | string
  description: string
  quantity: number
  unit_price: number
  amount: number
  type?: 'subscription' | 'proration' | 'addon' | 'discount' | 'tax' | 'adjustment' | string
  period_start?: string | null
  period_end?: string | null
}

export interface BillingPaymentRecord {
  id: number | string
  reference: string
  transaction_id?: string | null
  invoice_id?: number | string | null
  invoice_number?: string | null
  subscription_id?: number | null
  amount: number
  refunded_amount?: number
  currency: string
  method: string
  gateway?: string | null
  status: string
  paid_at: string | null
  refunded_at?: string | null
  notes?: string | null
  created_at: string
}

export interface CreditNoteRecord {
  id: number | string
  credit_note_number: string
  invoice_id?: number | string | null
  invoice_number?: string | null
  amount: number
  remaining_amount?: number
  currency: string
  reason?: string | null
  status: string
  issued_at: string
  applied_at?: string | null
}

export interface BillingAuditLogRecord {
  id: number | string
  action: string
  description?: string | null
  actor?: string | null
  actor_name?: string | null
  metadata?: Record<string, unknown> | null
  created_at: string
}

export interface BillingInvoiceDetail {
  id: number | string
  invoice_number: string
  type: string
  status: string
  payment_status: string
  issued_at: string | null
  due_at: string | null
  paid_at: string | null
  period_start: string | null
  period_end: string | null
  billing_cycle: 'monthly' | 'annual' | string | null
  subtotal: number
  proration_credit: number
  discount_amount: number
  tax_amount: number
  total: number
  amount_paid: number
  balance_due: number
  currency: string
  notes: string | null
  terms: string | null
  issuer: BillingPartyInfo
  bill_to: BillingPartyInfo
  plan: { id: number; name: string; slug?: string } | null
  line_items: BillingInvoiceLineItem[]
  payments: BillingPaymentRecord[]
  credit_notes: CreditNoteRecord[]
  audit_logs: BillingAuditLogRecord[]
}

export interface SubscriptionHistoryRecord {
  id: number | string
  subscription_id?: number
  action?: string
  from_plan?: { id: number; name: string; slug?: string } | null
  to_plan?: { id: number; name: string; slug?: string } | null
  plan?: SubscriptionPlan | null
  billing_cycle: 'monthly' | 'annual' | string
  status: string
  amount: number
  proration_credit?: number
  currency: string
  starts_at: string | null
  ends_at: string | null
  effective_at?: string | null
  cancelled_at?: string | null
  notes?: string | null
  created_at: string
}

export interface BillingProfile {
  company_name: string
  legal_name?: string | null
  billing_email: string
  phone?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  postal_code?: string | null
  country?: string | null
  tax_id?: string | null
  auto_renew?: boolean
  invoice_notes?: string | null
}
