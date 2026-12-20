import {
  api,
  deleteData,
  getData,
  getPaginated,
  patchData,
  postData,
  putData,
} from '@/lib/api/client'
import { downloadBlob } from '@/lib/utils'
import type { PlatformPayment, Subscription, SubscriptionPlan } from '@/types'
import type {
  AuditLog,
  BillingReportData,
  ChangePlanPayload,
  CreateRestaurantPayload,
  CreateSubscriptionPayload,
  CreateTicketPayload,
  CreditNotePayload,
  ExtendSubscriptionPayload,
  ImpersonateResponse,
  ManualInvoicePayload,
  OfflinePaymentPayload,
  PaymentSummary,
  PlanPayload,
  PlatformAnalytics,
  PlatformBillingDashboard,
  PlatformBranding,
  PlatformDashboard,
  PlatformInvoice,
  PlatformInvoiceDetailResponse,
  PlatformPaymentFullDetail,
  PlatformRestaurant,
  PlatformSettings,
  RefundPayload,
  RestaurantDetail,
  SubscriptionDetail,
  SupportReply,
  SupportTicket,
  TicketReplyPayload,
  UpdateRestaurantPayload,
  UpdateTicketPayload,
} from './types'

type Params = Record<string, unknown>

export const platformApi = {
  /* Dashboard */
  dashboard: () => getData<PlatformDashboard>('/platform/dashboard'),

  /* Billing Dashboard & Reports */
  billingDashboard: (params?: Params) =>
    getData<PlatformBillingDashboard>('/platform/billing/dashboard', params),
  billingReports: (params?: Params) =>
    getData<BillingReportData>('/platform/billing/reports', params),
  exportBillingReport: async (type: string, params?: Params, filename?: string) => {
    const response = await api.get<Blob>('/platform/billing/reports/export', {
      params: { ...params, type },
      responseType: 'blob',
    })
    downloadBlob(response.data, filename ?? `gosika-billing-${type}.csv`)
  },

  /* Restaurants */
  listRestaurants: (params?: Params) =>
    getPaginated<PlatformRestaurant>('/platform/restaurants', params),
  getRestaurant: (id: number | string) =>
    getData<RestaurantDetail>(`/platform/restaurants/${id}`),
  createRestaurant: (payload: CreateRestaurantPayload) =>
    postData<PlatformRestaurant>('/platform/restaurants', payload),
  updateRestaurant: (id: number | string, payload: UpdateRestaurantPayload) =>
    patchData<PlatformRestaurant>(`/platform/restaurants/${id}`, payload),
  updateRestaurantFeatures: (id: number | string, overrides: Record<string, boolean>) =>
    patchData<import('./types').RestaurantFeatureAccess>(`/platform/restaurants/${id}/features`, { overrides }),
  approveRestaurant: (id: number | string) =>
    postData<PlatformRestaurant>(`/platform/restaurants/${id}/approve`),
  suspendRestaurant: (id: number | string, reason: string) =>
    postData<PlatformRestaurant>(`/platform/restaurants/${id}/suspend`, { reason }),
  impersonateRestaurant: (id: number | string) =>
    postData<ImpersonateResponse>(`/platform/restaurants/${id}/impersonate`),

  /* Subscriptions */
  listSubscriptions: (params?: Params) =>
    getPaginated<Subscription>('/platform/subscriptions', params),
  getSubscription: (id: number | string) =>
    getData<SubscriptionDetail>(`/platform/subscriptions/${id}`),
  createSubscription: (payload: CreateSubscriptionPayload) =>
    postData<Subscription>('/platform/subscriptions', payload),
  renewSubscription: (id: number | string) =>
    postData<Subscription>(`/platform/subscriptions/${id}/renew`),
  cancelSubscription: (id: number | string, reason?: string) =>
    postData<Subscription>(`/platform/subscriptions/${id}/cancel`, { reason }),
  changeSubscriptionPlan: (id: number | string, payload: ChangePlanPayload) =>
    postData<Subscription>(`/platform/subscriptions/${id}/change-plan`, payload),
  extendSubscription: (id: number | string, payload: ExtendSubscriptionPayload) =>
    postData<Subscription>(`/platform/subscriptions/${id}/extend`, payload),
  suspendSubscription: (id: number | string, reason: string) =>
    postData<Subscription>(`/platform/subscriptions/${id}/suspend`, { reason }),
  reactivateSubscription: (id: number | string, reason?: string) =>
    postData<Subscription>(`/platform/subscriptions/${id}/reactivate`, reason ? { reason } : {}),

  /* Plans */
  listPlans: (params?: Params) => getData<SubscriptionPlan[]>('/platform/plans', params),
  listPlanFeatures: (businessType?: string) =>
    getData<import('./types').PlanFeatureOption[]>(
      '/platform/plan-features',
      businessType ? { business_type: businessType } : undefined,
    ),
  createPlan: (payload: PlanPayload) => postData<SubscriptionPlan>('/platform/plans', payload),
  updatePlan: (id: number | string, payload: PlanPayload) =>
    patchData<SubscriptionPlan>(`/platform/plans/${id}`, payload),
  deletePlan: (id: number | string) =>
    deleteData<{ message: string }>(`/platform/plans/${id}`),
  duplicatePlan: (id: number | string) =>
    postData<SubscriptionPlan>(`/platform/plans/${id}/duplicate`),
  archivePlan: (id: number | string) =>
    postData<SubscriptionPlan>(`/platform/plans/${id}/archive`),

  /* Invoices */
  listInvoices: (params?: Params) =>
    getPaginated<PlatformInvoice>('/platform/invoices', params),
  createInvoice: (payload: ManualInvoicePayload) =>
    postData<import('@/modules/subscriptions/types').BillingInvoiceDetail>('/platform/invoices', payload),
  getInvoice: (id: number | string) =>
    getData<import('@/modules/subscriptions/types').BillingInvoiceDetail>(`/platform/invoices/${id}`),
  downloadInvoicePdf: async (id: number | string, filename?: string) => {
    const response = await api.get<Blob>(`/platform/invoices/${id}/pdf`, {
      responseType: 'blob',
    })
    downloadBlob(response.data, filename ?? `invoice-${id}.pdf`)
  },
  sendInvoiceEmail: (id: number | string) =>
    postData<{ recipient: string }>(`/platform/invoices/${id}/send`),
  cancelInvoice: (id: number | string, reason: string) =>
    postData<import('@/modules/subscriptions/types').BillingInvoiceDetail>(`/platform/invoices/${id}/cancel`, { reason }),
  issueCreditNote: (id: number | string, payload: CreditNotePayload) =>
    postData<{ credit_note: unknown; invoice: import('@/modules/subscriptions/types').BillingInvoiceDetail }>(
      `/platform/invoices/${id}/credit-notes`,
      payload,
    ),
  recordOfflinePayment: (id: number | string, payload: OfflinePaymentPayload) =>
    postData<{ payment: unknown; invoice: import('@/modules/subscriptions/types').BillingInvoiceDetail }>(
      `/platform/invoices/${id}/payments`,
      payload,
    ),

  /* Payments */
  listPayments: (params?: Params) =>
    getPaginated<PlatformPayment>('/platform/payments', params),
  getPayment: (id: number | string) =>
    getData<PlatformPaymentFullDetail>(`/platform/payments/${id}`),
  verifyPayment: (id: number | string) =>
    postData<PlatformPayment>(`/platform/payments/${id}/verify`),
  verifyGatewayPayment: (id: number | string) =>
    postData<PlatformPayment>(`/platform/payments/${id}/verify-gateway`),
  refundPayment: (id: number | string, payload: RefundPayload) =>
    postData<PlatformPayment>(`/platform/payments/${id}/refund`, payload),

  /* Analytics */
  analytics: (params: { from: string; to: string; business_type?: string }) =>
    getData<PlatformAnalytics>('/platform/analytics', params),

  /* Support */
  listTickets: (params?: Params) =>
    getPaginated<SupportTicket>('/platform/support-tickets', params),
  createTicket: (payload: CreateTicketPayload) =>
    postData<SupportTicket>('/platform/support-tickets', payload),
  updateTicket: (id: number | string, payload: UpdateTicketPayload) =>
    patchData<SupportTicket>(`/platform/support-tickets/${id}`, payload),
  replyToTicket: (id: number | string, payload: TicketReplyPayload) =>
    postData<SupportReply>(`/platform/support-tickets/${id}/replies`, payload),

  /* Settings */
  getSettings: () => getData<PlatformSettings>('/platform/settings'),
  updateSettings: (payload: Partial<PlatformSettings>) =>
    putData<PlatformSettings>('/platform/settings', payload),
  sendTestEmail: (recipient: string) =>
    postData<{ recipient: string }>('/platform/settings/email/test', { recipient }),
  uploadLogo: (file: File) => {
    const body = new FormData()
    body.append('logo', file)
    return postData<PlatformBranding>('/platform/settings/logo', body)
  },
  deleteLogo: () => deleteData<PlatformBranding>('/platform/settings/logo'),

  /* Audit logs */
  listAuditLogs: (params?: Params) => getPaginated<AuditLog>('/platform/audit-logs', params),
}

export type PlatformApi = typeof platformApi
export type { PaymentSummary }
