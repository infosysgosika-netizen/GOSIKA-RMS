import {
  deleteData,
  getData,
  getPaginated,
  patchData,
  postData,
  putData,
} from '@/lib/api/client'
import type { PlatformPayment, Subscription, SubscriptionPlan } from '@/types'
import type {
  AuditLog,
  ChangePlanPayload,
  CreateRestaurantPayload,
  CreateSubscriptionPayload,
  CreateTicketPayload,
  ImpersonateResponse,
  PaymentSummary,
  PlanPayload,
  PlatformAnalytics,
  PlatformBranding,
  PlatformDashboard,
  PlatformRestaurant,
  PlatformSettings,
  RefundPayload,
  RestaurantDetail,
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
  createSubscription: (payload: CreateSubscriptionPayload) =>
    postData<Subscription>('/platform/subscriptions', payload),
  renewSubscription: (id: number | string) =>
    postData<Subscription>(`/platform/subscriptions/${id}/renew`),
  cancelSubscription: (id: number | string, reason?: string) =>
    postData<Subscription>(`/platform/subscriptions/${id}/cancel`, { reason }),
  changeSubscriptionPlan: (id: number | string, payload: ChangePlanPayload) =>
    postData<Subscription>(`/platform/subscriptions/${id}/change-plan`, payload),

  /* Plans */
  listPlans: () => getData<SubscriptionPlan[]>('/platform/plans'),
  listPlanFeatures: () => getData<import('./types').PlanFeatureOption[]>('/platform/plan-features'),
  createPlan: (payload: PlanPayload) => postData<SubscriptionPlan>('/platform/plans', payload),
  updatePlan: (id: number | string, payload: PlanPayload) =>
    patchData<SubscriptionPlan>(`/platform/plans/${id}`, payload),
  deletePlan: (id: number | string) =>
    deleteData<{ message: string }>(`/platform/plans/${id}`),

  /* Payments */
  listPayments: (params?: Params) =>
    getPaginated<PlatformPayment>('/platform/payments', params),
  verifyPayment: (id: number | string) =>
    postData<PlatformPayment>(`/platform/payments/${id}/verify`),
  refundPayment: (id: number | string, payload: RefundPayload) =>
    postData<PlatformPayment>(`/platform/payments/${id}/refund`, payload),

  /* Analytics */
  analytics: (params: { from: string; to: string }) =>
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
