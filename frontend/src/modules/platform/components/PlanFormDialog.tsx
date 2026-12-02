import { useEffect, useState } from 'react'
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
import { Input, Select, Switch, Textarea } from '@/components/ui/input'
import { slugify, titleCase } from '@/lib/utils'
import type { SubscriptionPlan } from '@/types'
import type { PlanFeatureLimitType, PlanFeatureInput, PlanPayload } from '../types'

interface FeatureRow {
  key: string
  label: string
  limit_type: PlanFeatureLimitType
  limit_value: string
}

interface FormState {
  name: string
  description: string
  monthly_price: string
  annual_price: string
  trial_days: string
  max_branches: string
  max_staff: string
  is_active: boolean
  features: FeatureRow[]
}

const EMPTY_FORM: FormState = {
  name: '',
  description: '',
  monthly_price: '',
  annual_price: '',
  trial_days: '14',
  max_branches: '',
  max_staff: '',
  is_active: true,
  features: [],
}

function planToForm(plan: SubscriptionPlan | null): FormState {
  if (!plan) return { ...EMPTY_FORM, features: [] }
  const features = Array.isArray(plan.features)
    ? plan.features.map((feature, index) => {
        if (typeof feature === 'string') {
          return {
            key: slugify(feature) || `feature-${index}`,
            label: feature,
            limit_type: 'boolean' as PlanFeatureLimitType,
            limit_value: '',
          }
        }
        return {
          key: feature.key,
          label: feature.label,
          limit_type: feature.limit_type,
          limit_value: feature.limit_value === null ? '' : String(feature.limit_value),
        }
      })
    : []

  return {
    name: plan.name,
    description: plan.description ?? '',
    monthly_price: String(plan.monthly_price ?? ''),
    annual_price: String(plan.annual_price ?? ''),
    trial_days: String(plan.trial_days ?? 0),
    max_branches: plan.max_branches === null ? '' : String(plan.max_branches),
    max_staff: plan.max_staff === null ? '' : String(plan.max_staff),
    is_active: plan.is_active,
    features,
  }
}

const FEATURE_TYPES: PlanFeatureLimitType[] = ['boolean', 'number', 'unlimited']

export function PlanFormDialog({
  open,
  onOpenChange,
  plan,
  submitting,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  plan: SubscriptionPlan | null
  submitting: boolean
  onSubmit: (payload: PlanPayload) => void
}) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (open) {
      setForm(planToForm(plan))
      setErrors({})
    }
  }, [open, plan])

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
      features: [...previous.features, { key: '', label: '', limit_type: 'boolean', limit_value: '' }],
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

    const features: PlanFeatureInput[] = []
    form.features.forEach((feature, index) => {
      const label = feature.label.trim()
      const key = slugify(feature.key || feature.label)
      if (!label) next[`feature-${index}-label`] = 'Feature label is required'
      if (!key) next[`feature-${index}-key`] = 'Feature key is required'
      let limitValue: number | null = null
      if (feature.limit_type === 'number') {
        const parsed = Number(feature.limit_value)
        if (feature.limit_value === '' || Number.isNaN(parsed) || parsed < 0) {
          next[`feature-${index}-limit`] = 'Enter a limit'
        } else {
          limitValue = parsed
        }
      }
      if (feature.limit_type === 'boolean') limitValue = 1
      if (key && label) {
        features.push({ key, label, limit_value: limitValue, limit_type: feature.limit_type })
      }
    })

    setErrors(next)
    if (Object.keys(next).length > 0) return null

    return {
      name,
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
            Plans define pricing, branch and staff limits, and the features restaurants can use.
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
                description="Inactive plans cannot be assigned to new restaurants."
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
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-ink">Features</p>
                <p className="text-xs text-muted">Rows are shown on the plan card and billing screens.</p>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={addFeature}>
                <Plus className="h-3.5 w-3.5" /> Add feature
              </Button>
            </div>

            <div className="space-y-3 p-4">
              {form.features.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted">No features added yet.</p>
              ) : (
                form.features.map((feature, index) => (
                  <div
                    key={index}
                    className="grid gap-2 rounded-lg border border-line bg-[#FAFBF8] p-3 sm:grid-cols-[1fr_1fr_140px_110px_auto]"
                  >
                    <div>
                      <Input
                        aria-label={`Feature ${index + 1} label`}
                        value={feature.label}
                        onChange={(event) => setFeature(index, { label: event.target.value })}
                        placeholder="Label"
                        invalid={Boolean(errors[`feature-${index}-label`])}
                      />
                      {errors[`feature-${index}-label`] ? (
                        <p className="mt-1 text-[11px] text-danger">{errors[`feature-${index}-label`]}</p>
                      ) : null}
                    </div>
                    <div>
                      <Input
                        aria-label={`Feature ${index + 1} key`}
                        value={feature.key}
                        onChange={(event) => setFeature(index, { key: event.target.value })}
                        placeholder="key"
                        invalid={Boolean(errors[`feature-${index}-key`])}
                      />
                      {errors[`feature-${index}-key`] ? (
                        <p className="mt-1 text-[11px] text-danger">{errors[`feature-${index}-key`]}</p>
                      ) : null}
                    </div>
                    <Select
                      aria-label={`Feature ${index + 1} limit type`}
                      value={feature.limit_type}
                      onChange={(event) =>
                        setFeature(index, { limit_type: event.target.value as PlanFeatureLimitType })
                      }
                    >
                      {FEATURE_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {titleCase(type)}
                        </option>
                      ))}
                    </Select>
                    <div>
                      <Input
                        aria-label={`Feature ${index + 1} limit value`}
                        type="number"
                        min={0}
                        value={feature.limit_value}
                        disabled={feature.limit_type !== 'number'}
                        onChange={(event) => setFeature(index, { limit_value: event.target.value })}
                        placeholder={feature.limit_type === 'number' ? '0' : '—'}
                        invalid={Boolean(errors[`feature-${index}-limit`])}
                      />
                      {errors[`feature-${index}-limit`] ? (
                        <p className="mt-1 text-[11px] text-danger">{errors[`feature-${index}-limit`]}</p>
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
