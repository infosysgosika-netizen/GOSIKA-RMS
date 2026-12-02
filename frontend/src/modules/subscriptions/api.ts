import { getData, postData } from '@/lib/api/client'
import type { BillingResponse, ChangePlanPayload } from './types'

export const billingApi = {
  get: () => getData<BillingResponse>('/billing'),
  changePlan: (payload: ChangePlanPayload) => postData<BillingResponse>('/billing/change-plan', payload),
}
