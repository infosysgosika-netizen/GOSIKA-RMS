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
