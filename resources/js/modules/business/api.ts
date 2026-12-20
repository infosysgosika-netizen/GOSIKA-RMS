import { getData, postData, putData } from '@/lib/api/client'

export interface BusinessType {
  id: number
  code: string
  name: string
  description: string | null
  icon: string | null
  default_modules: string[]
  available_modules: string[]
  status: 'active' | 'inactive'
  sort_order: number
  tenant_profiles_count?: number
}

export interface ModuleItem {
  module_key: string
  name: string
  description: string | null
  category: 'core' | 'industry' | string
  version: string
  dependencies: string[]
  status: 'development' | 'testing' | 'available' | 'deprecated' | 'disabled'
  is_core: boolean
  is_regulated: boolean
  enabled?: boolean
  enabled_at?: string | null
  active_tenants?: number
}

export interface BusinessProfileResponse {
  tenant: {
    id: number
    name: string
    slug: string
    phone: string | null
    address: string | null
    city: string | null
    country: string | null
    currency: string
    timezone: string
  }
  profile: {
    id: number
    business_type_id: number
    legal_name: string | null
    registration_number: string | null
    pan_number: string | null
    vat_registered: boolean
    vat_number: string | null
    onboarding_completed_at: string | null
    business_type?: BusinessType
  } | null
  enabled_modules: string[]
  onboarding_completed: boolean
}

export interface BusinessPlanOption {
  id: number
  name: string
  slug: string
  business_type_code: string | null
  business_type_name: string
  description: string | null
  monthly_price: number
  annual_price: number
  trial_days: number
  max_branches: number | null
  max_staff: number | null
  features: Array<{ key: string; label: string }>
  included_modules: string[]
}

export const businessApi = {
  categories: () => getData<BusinessType[]>('/business/categories'),
  plans: (businessType?: string) =>
    getData<BusinessPlanOption[]>(
      '/business/plans',
      businessType ? { business_type: businessType } : undefined,
    ),
  profile: () => getData<BusinessProfileResponse>('/business/profile'),
  completeOnboarding: (payload: {
    business_type_code: string
    plan_id?: number
    legal_name: string
    registration_number?: string
    pan_number?: string
    vat_registered?: boolean
    vat_number?: string
    phone?: string
    address?: string
    city?: string
    modules?: string[]
  }) => postData('/business/onboarding', payload),
  modules: () => getData<ModuleItem[]>('/business/modules'),
  toggleModule: (moduleKey: string, enabled: boolean) =>
    putData(`/business/modules/${moduleKey}`, { enabled }),
}
