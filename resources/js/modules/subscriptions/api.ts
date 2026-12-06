import { getData, postData } from '@/lib/api/client'
import type { BillingResponse, ChangePlanPayload, InvoicePaymentStart } from './types'

export const billingApi = {
  get: () => getData<BillingResponse>('/billing'),
  changePlan: (payload: ChangePlanPayload) =>
    postData<InvoicePaymentStart>('/billing/change-plan', payload),
  payInvoice: (id: number | string) =>
    postData<InvoicePaymentStart>(`/billing/invoices/${id}/pay`),
}
