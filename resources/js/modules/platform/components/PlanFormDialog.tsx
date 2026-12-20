import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FormField } from '@/components/ui/form-field'
import { Input, Switch, Textarea } from '@/components/ui/input'
import { slugify } from '@/lib/utils'
import type { SubscriptionPlan } from '@/types'
import { BusinessCategorySelect } from './BusinessCategorySelect'
import { platformApi } from '../api'
import type { PlanFeatureInput, PlanFeatureOption, PlanPayload } from '../types'

interface FeatureRow {
  label: string
}

interface FormState {
  name: string
  business_type_code: string
  description: string
  monthly_price: string
  annual_price: string
  trial_days: string
  max_branches: string
  max_staff: string
  is_active: boolean
  enabledFeatureKeys: string[]
  features: FeatureRow[]
}

const EMPTY_FORM: FormState = {
  name: '',
  business_type_code: '',
  description: '',
  monthly_price: '',
  annual_price: '',
  trial_days: '14',
  max_branches: '',
  max_staff: '',
  is_active: true,
  enabledFeatureKeys: [],
  features: [],
}

function planToForm(plan: SubscriptionPlan | null, featureCatalog: PlanFeatureOption[]): FormState {
  if (!plan) return { ...EMPTY_FORM, enabledFeatureKeys: [], features: [] }
  const knownKeys = new Set(featureCatalog.map((feature) => feature.key))
  const planFeatures = Array.isArray(plan.features) ? plan.features : []
  const enabledFeatureKeys = planFeatures
    .filter((feature) => typeof feature !== 'string' && knownKeys.has(feature.key))
    .map((feature) => (typeof feature === 'string' ? '' : feature.key))
  const features = planFeatures
    .filter((feature) => typeof feature === 'string' || !knownKeys.has(feature.key))
    .map((feature) => ({ label: typeof feature === 'string' ? feature : feature.label }))

  if (plan.features_configured === false && enabledFeatureKeys.length === 0) {
    enabledFeatureKeys.push(...featureCatalog.map((feature) => feature.key))
  }

  return {
    name: plan.name,
    business_type_code: (plan as { business_type_code?: string | null }).business_type_code ?? '',
    description: plan.description ?? '',
    monthly_price: String(plan.monthly_price ?? ''),
    annual_price: String(plan.annual_price ?? ''),
    trial_days: String(plan.trial_days ?? 0),
    max_branches: plan.max_branches === null ? '' : String(plan.max_branches),
    max_staff: plan.max_staff === null ? '' : String(plan.max_staff),
    is_active: plan.is_active,
    enabledFeatureKeys,
    features,
  }
}

export function PlanFormDialog({
  open,
  onOpenChange,
  plan,
  featureCatalog,
  submitting,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  plan: SubscriptionPlan | null
  featureCatalog: PlanFeatureOption[]
  submitting: boolean
  onSubmit: (payload: PlanPayload) => void
}) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const categoryFeaturesQuery = useQuery({
    queryKey: ['platform', 'plan-features', form.business_type_code || 'all'],
    queryFn: () => platformApi.listPlanFeatures(form.business_type_code || undefined),
    enabled: open && Boolean(form.business_type_code),
  })

  const activeFeatures: PlanFeatureOption[] = form.business_type_code
    ? (categoryFeaturesQuery.data ?? featureCatalog)
    : featureCatalog

  useEffect(() => {
    if (open) {
      setForm(planToForm(plan, featureCatalog))
      setErrors({})
    }
  }, [open, plan, featureCatalog])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }))

  const setFeature = (index: number, patch: Partial<FeatureRow>) =>
    setForm((previous) => ({
      ...previous,
      features: previous.features.map((feature, i) => (i === index ? { ...feature, ...patch } : feature)),
    }))

  const addFeature = () =>
    setForm((previous) => ({
      ...previous,
      features: [...previous.features, { label: '' }],
    }))

  const removeFeature = (index: number) =>
    setForm((previous) => ({
      ...previous,
      features: previous.features.filter((_, i) => i !== index),
    }))

  const validate = (): PlanPayload | null => {
    const next: Record<string, string> = {}
    const name = form.name.trim()
    if (!name) next.name = 'Plan name is required'

    const monthly = Number(form.monthly_price)
    if (form.monthly_price === '' || Number.isNaN(monthly) || monthly < 0) {
      next.monthly_price = 'Enter a valid monthly price'
    }
    const annual = Number(form.annual_price)
    if (form.annual_price === '' || Number.isNaN(annual) || annual < 0) {
      next.annual_price = 'Enter a valid annual price'
    }
    const trial = Number(form.trial_days)
    if (!Number.isInteger(trial) || trial < 0) next.trial_days = 'Enter a whole number of days'

    const parseLimit = (value: string): number | null | undefined => {
      if (value.trim() === '') return null
      const parsed = Number(value)
      return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined
    }
    const maxBranches = parseLimit(form.max_branches)
    if (maxBranches === undefined) next.max_branches = 'Enter a whole number or leave blank'
    const maxStaff = parseLimit(form.max_staff)
    if (maxStaff === undefined) next.max_staff = 'Enter a whole number or leave blank'

    const activeKeys = new Set(activeFeatures.map((f) => f.key))
    const features: PlanFeatureInput[] = activeFeatures
      .filter((feature) => form.enabledFeatureKeys.includes(feature.key) && activeKeys.has(feature.key))
      .map((feature) => ({
        key: feature.key,
        label: feature.label,
        limit_value: 1,
        limit_type: 'boolean',
      }))

    form.features.forEach((feature, index) => {
      const label = feature.label.trim()
      if (!label) next[`feature-${index}-label`] = 'Feature label is required'
      if (label) {
        features.push({
          key: `highlight:${index + 1}-${slugify(label) || 'note'}`,
          label,
          limit_value: null,
          limit_type: 'boolean',
        })
      }
    })

    setErrors(next)
    if (Object.keys(next).length > 0) return null

    return {
      name,
      business_type_code: form.business_type_code || null,
      description: form.description.trim() || undefined,
      monthly_price: monthly,
      annual_price: annual,
      trial_days: trial,
      max_branches: maxBranches ?? null,
      max_staff: maxStaff ?? null,
      is_active: form.is_active,
      sort_order: plan?.sort_order,
      features,
    }
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const payload = validate()
    if (payload) onSubmit(payload)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{plan ? `Edit ${plan.name}` : 'Create a plan'}</DialogTitle>
          <DialogDescription>
            Plans define pricing, branch and staff limits, and the features businesses can use.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Plan name" htmlFor="plan-name" required error={errors.name}>
              <Input
                id="plan-name"
                value={form.name}
                onChange={(event) => set('name', event.target.value)}
                invalid={Boolean(errors.name)}
                placeholder="Business"
              />
            </FormField>
            <div className="flex items-end pb-1">
              <Switch
                checked={form.is_active}
                onChange={(checked) => set('is_active', checked)}
                label="Active plan"
                description="Inactive plans cannot be assigned to new businesses."
              />
            </div>
          </div>

          <FormField label="Description" htmlFor="plan-description">
            <Textarea
              id="plan-description"
              value={form.description}
              onChange={(event) => set('description', event.target.value)}
              placeholder="Who this plan is for and what it includes"
              className="min-h-[72px]"
            />
          </FormField>

          <FormField label="Business category" htmlFor="plan-category" hint="Controls which modules/features are available in this plan. Leave as All categories for a universal plan.">
            <BusinessCategorySelect
              value={form.business_type_code}
              onChange={(value) => set('business_type_code', value)}
              className="w-full"
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Monthly price (NPR)" htmlFor="plan-monthly" required error={errors.monthly_price}>
              <Input
                id="plan-monthly"
                type="number"
                min={0}
                step="0.01"
                value={form.monthly_price}
                onChange={(event) => set('monthly_price', event.target.value)}
                invalid={Boolean(errors.monthly_price)}
              />
            </FormField>
            <FormField label="Annual price (NPR)" htmlFor="plan-annual" required error={errors.annual_price}>
              <Input
                id="plan-annual"
                type="number"
                min={0}
                step="0.01"
                value={form.annual_price}
                onChange={(event) => set('annual_price', event.target.value)}
                invalid={Boolean(errors.annual_price)}
              />
            </FormField>
            <FormField label="Trial days" htmlFor="plan-trial" required error={errors.trial_days}>
              <Input
                id="plan-trial"
                type="number"
                min={0}
                step={1}
                value={form.trial_days}
                onChange={(event) => set('trial_days', event.target.value)}
                invalid={Boolean(errors.trial_days)}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Max branches"
              htmlFor="plan-branches"
              error={errors.max_branches}
              hint="Leave blank for unlimited."
            >
              <Input
                id="plan-branches"
                type="number"
                min={0}
                step={1}
                value={form.max_branches}
                onChange={(event) => set('max_branches', event.target.value)}
                invalid={Boolean(errors.max_branches)}
                placeholder="Unlimited"
              />
            </FormField>
            <FormField
              label="Max staff"
              htmlFor="plan-staff"
              error={errors.max_staff}
              hint="Leave blank for unlimited."
            >
              <Input
                id="plan-staff"
                type="number"
                min={0}
                step={1}
                value={form.max_staff}
                onChange={(event) => set('max_staff', event.target.value)}
                invalid={Boolean(errors.max_staff)}
                placeholder="Unlimited"
              />
            </FormField>
          </div>

          <div className="rounded-xl border border-line">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-ink">
                  Package features {form.business_type_code ? `(${form.business_type_code.replace(/_/g, ' ')})` : '(All categories)'}
                </p>
                <p className="text-xs text-muted">
                  Only features mapped to the selected category&apos;s modules appear here.{' '}
                  <Link to="/platform/business-categories" className="font-semibold text-blue-600 hover:underline">
                    Manage category modules
                  </Link>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => set('enabledFeatureKeys', activeFeatures.map((f) => f.key))}
                  disabled={submitting}
                >
                  Select all
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => set('enabledFeatureKeys', [])}
                  disabled={submitting}
                >
                  Clear
                </Button>
              </div>
            </div>
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              {activeFeatures.map((feature) => (
                <div key={feature.key} className="rounded-lg border border-line bg-[#FAFBF8] p-3">
                  <Switch
                    checked={form.enabledFeatureKeys.includes(feature.key)}
                    onChange={(checked) =>
                      set(
                        'enabledFeatureKeys',
                        checked
                          ? [...form.enabledFeatureKeys, feature.key]
                          : form.enabledFeatureKeys.filter((key) => key !== feature.key),
                      )
                    }
                    label={feature.label}
                    description={feature.description}
                    disabled={submitting}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-line">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-ink">Plan highlights</p>
                <p className="text-xs text-muted">Optional display-only notes shown on plan cards; they do not enable pages.</p>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={addFeature}>
                <Plus className="h-3.5 w-3.5" /> Add highlight
              </Button>
            </div>

            <div className="space-y-3 p-4">
              {form.features.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted">No extra highlights.</p>
              ) : (
                form.features.map((feature, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-2 rounded-lg border border-line bg-[#FAFBF8] p-3"
                  >
                    <div className="flex-1">
                      <Input
                        aria-label={`Plan highlight ${index + 1}`}
                        value={feature.label}
                        onChange={(event) => setFeature(index, { label: event.target.value })}
                        placeholder="For example: Priority support"
                        invalid={Boolean(errors[`feature-${index}-label`])}
                      />
                      {errors[`feature-${index}-label`] ? (
                        <p className="mt-1 text-[11px] text-danger">{errors[`feature-${index}-label`]}</p>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => removeFeature(index)}
                      aria-label={`Remove feature ${index + 1}`}
                    >
                      <Trash2 className="h-4 w-4 text-danger" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {plan ? 'Save changes' : 'Create plan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
