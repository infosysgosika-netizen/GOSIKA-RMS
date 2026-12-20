import { Archive, Check, Copy, Pencil, Trash2, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatCurrency } from '@/lib/utils'
import type { PlanFeature, SubscriptionPlan } from '@/types'

function featureList(features: SubscriptionPlan['features']): PlanFeature[] {
  if (!Array.isArray(features)) return []
  return features.map((feature, index) => {
    if (typeof feature === 'string') {
      return { key: `feature-${index}`, label: feature, limit_value: null, limit_type: 'boolean' }
    }
    return feature
  })
}

function featureLimit(feature: PlanFeature): string | null {
  if (feature.limit_type === 'unlimited') return 'Unlimited'
  if (feature.limit_type === 'boolean') return null
  if (feature.limit_value === null) return 'Unlimited'
  return String(feature.limit_value)
}

export function PlanCard({
  plan,
  onEdit,
  onDelete,
  onDuplicate,
  onArchive,
}: {
  plan: SubscriptionPlan
  onEdit: (plan: SubscriptionPlan) => void
  onDelete: (plan: SubscriptionPlan) => void
  onDuplicate?: (plan: SubscriptionPlan) => void
  onArchive?: (plan: SubscriptionPlan) => void
}) {
  const features = featureList(plan.features)

  return (
    <Card className="flex h-full flex-col">
      <div className="flex-1 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-ink">{plan.name}</h3>
              <Badge variant="info">
                {(plan as { business_type_name?: string }).business_type_name ?? 'All Categories'}
              </Badge>
              {!plan.is_active ? <Badge variant="neutral">Inactive</Badge> : null}
            </div>
            <p className="mt-1 min-h-[32px] text-[13px] leading-relaxed text-muted">
              {plan.description || 'Subscription plan'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-soft px-2 py-1 text-[11px] font-semibold text-forest">
            <Users className="h-3 w-3" />
            {plan.subscribers_count ?? 0}
          </span>
        </div>

        <div className="mt-4 flex items-end gap-2">
          <span className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-ink">
            {formatCurrency(plan.monthly_price, 'NPR', { decimals: 0 })}
          </span>
          <span className="pb-0.5 text-xs text-muted">/ month</span>
        </div>
        <p className="mt-1 text-xs text-muted">
          {formatCurrency(plan.annual_price, 'NPR', { decimals: 0 })} billed annually
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-line bg-[#FAFBF8] px-3 py-2">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">Branches</dt>
            <dd className="mt-0.5 text-[13px] font-semibold text-ink">
              {plan.max_branches ?? 'Unlimited'}
            </dd>
          </div>
          <div className="rounded-lg border border-line bg-[#FAFBF8] px-3 py-2">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">Staff</dt>
            <dd className="mt-0.5 text-[13px] font-semibold text-ink">
              {plan.max_staff ?? 'Unlimited'}
            </dd>
          </div>
          <div className="rounded-lg border border-line bg-[#FAFBF8] px-3 py-2">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">Trial</dt>
            <dd className="mt-0.5 text-[13px] font-semibold text-ink">{plan.trial_days} days</dd>
          </div>
          <div className="rounded-lg border border-line bg-[#FAFBF8] px-3 py-2">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">Status</dt>
            <dd className="mt-0.5 text-[13px] font-semibold text-ink">
              {plan.is_active ? 'Active' : 'Inactive'}
            </dd>
          </div>
        </dl>

        <div className="mt-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Included</p>
          {features.length === 0 ? (
            <p className="mt-2 text-xs text-muted">No features configured.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {features.map((feature) => {
                const limit = featureLimit(feature)
                return (
                  <li key={feature.key} className="flex items-start gap-2 text-[13px] text-ink">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#177245]" />
                    <span className="min-w-0 flex-1">{feature.label}</span>
                    {limit ? (
                      <span className="shrink-0 text-[11px] font-medium text-muted">{limit}</span>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
        {onDuplicate ? (
          <Button variant="ghost" size="sm" onClick={() => onDuplicate(plan)} title={`Duplicate ${plan.name}`}>
            <Copy className="h-3.5 w-3.5" /> Duplicate
          </Button>
        ) : null}
        {onArchive ? (
          <Button variant="ghost" size="sm" onClick={() => onArchive(plan)} title={`Archive ${plan.name}`}>
            <Archive className="h-3.5 w-3.5" /> Archive
          </Button>
        ) : null}
        <Button variant="secondary" size="sm" onClick={() => onEdit(plan)}>
          <Pencil className="h-3.5 w-3.5" /> Edit
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onDelete(plan)} aria-label={`Delete ${plan.name}`}>
          <Trash2 className="h-3.5 w-3.5 text-danger" />
        </Button>
      </div>
    </Card>
  )
}
