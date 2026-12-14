import { API_BASE_URL, api, getData, getPaginated, postData, putData } from '@/lib/api/client'
import { downloadBlob } from '@/lib/utils'
import type {
  BillingInvoice,
  BillingInvoiceDetail,
  BillingPaymentRecord,
  BillingResponse,
  ChangePlanPayload,
  InvoicePaymentStart,
  PlanChangePreview,
  SubscriptionHistoryRecord,
} from './types'

export interface ScheduledPlanChange {
  id?: number | string
  plan_id?: number
  plan_name?: string
  plan?: { id: number; name: string; slug?: string } | null
  billing_cycle?: 'monthly' | 'annual' | string
  effective_at?: string | null
  reason?: string | null
}

export interface BillingOverviewResponse extends BillingResponse {
  scheduled_change?: ScheduledPlanChange | null
}

export interface SubscriptionHistoryItem extends SubscriptionHistoryRecord {
  change_type?: string | null
  invoice_number?: string | null
  invoice_id?: number | string | null
  reason?: string | null
  previous_plan?: { id: number; name: string; slug?: string } | null
  new_plan?: { id: number; name: string; slug?: string } | null
}

export interface BillingProfilePayload {
  billing_name: string
  billing_email: string
  billing_phone: string
  billing_address: string
  tax_number: string
  company_name?: string | null
  phone?: string | null
  address?: string | null
  tax_id?: string | null
}

export interface BillingInvoiceListParams {
  page?: number
  per_page?: number
  status?: string
  search?: string
}

export interface BillingPaymentListParams {
  page?: number
  per_page?: number
  status?: string
  search?: string
}

export const billingApi = {
  get: () => getData<BillingOverviewResponse>('/billing'),

  previewPlanChange: (payload: ChangePlanPayload) =>
    postData<PlanChangePreview>('/billing/change-plan/preview', payload),

  changePlan: (payload: ChangePlanPayload) =>
    postData<InvoicePaymentStart>('/billing/change-plan', payload),

  payInvoice: (id: number | string, flow?: string) =>
    postData<InvoicePaymentStart>(`/billing/invoices/${id}/pay`, flow ? { flow } : undefined),

  listInvoices: (params?: BillingInvoiceListParams) =>
    getPaginated<BillingInvoice>('/billing/invoices', params),

  getInvoice: (id: number | string) =>
    getData<BillingInvoiceDetail>(`/billing/invoices/${id}`),

  downloadInvoicePdfUrl: (id: number | string) =>
    `${API_BASE_URL}/billing/invoices/${id}/pdf`,

  downloadInvoicePdf: async (id: number | string, filename?: string) => {
    const response = await api.get<Blob>(`/billing/invoices/${id}/pdf`, {
      responseType: 'blob',
    })
    downloadBlob(response.data, filename ?? `invoice-${id}.pdf`)
  },

  printInvoiceUrl: (id: number | string) =>
    `${API_BASE_URL}/billing/invoices/${id}/print`,

  listPayments: (params?: BillingPaymentListParams) =>
    getPaginated<BillingPaymentRecord>('/billing/payments', params),

  listHistory: () => getData<SubscriptionHistoryItem[]>('/billing/history'),

  getProfile: () => getData<BillingProfilePayload>('/billing/profile'),

  updateProfile: (payload: BillingProfilePayload) =>
    putData<BillingProfilePayload>('/billing/profile', payload),
}
