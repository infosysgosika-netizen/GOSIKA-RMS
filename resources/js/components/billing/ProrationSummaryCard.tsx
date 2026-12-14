import { AlertTriangle, ArrowRight, Calendar, CheckCircle2, Info, Sparkles } from 'lucide-react'
import { Badge, type BadgeVariant } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn, formatCurrency, formatDate, titleCase } from '@/lib/utils'
import type { PlanChangePreview, PlanChangeType } from '@/modules/subscriptions/types'

export interface ProrationSummaryCardProps {
  preview: PlanChangePreview
  currency?: string
  className?: string
}

const CHANGE_TYPE_VARIANTS: Record<PlanChangeType, BadgeVariant> = {
  upgrade: 'success',
  downgrade: 'warning',
  renewal: 'info',
  same: 'neutral',
}

export function ProrationSummaryCard({ preview, currency, className }: ProrationSummaryCardProps) {
  const activeCurrency = currency ?? preview.currency ?? 'NPR'
  const hasProration = preview.proration_credit > 0
  const hasDiscount = preview.discount_amount > 0
  const hasTax = preview.tax_amount > 0
  const hasWarnings = preview.limit_warnings.length > 0

  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardHeader className="bg-canvas/50">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-forest" />
          <CardTitle>Plan Change Summary</CardTitle>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={CHANGE_TYPE_VARIANTS[preview.change_type] ?? 'neutral'}>
            {titleCase(preview.change_type)}
          </Badge>
          <Badge variant="outline">{titleCase(preview.billing_cycle)}</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Current vs Target Plan */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-canvas/40 px-4 py-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted">Current Plan</p>
            <p className="mt-0.5 text-sm font-semibold text-ink">
              {preview.current_plan?.name ?? 'No active plan'}
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
          <div className="text-right">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted">Selected Plan</p>
            <p className="mt-0.5 text-sm font-semibold text-forest">{preview.target_plan.name}</p>
          </div>
        </div>

        {/* Remaining Days / Proration Context */}
        {preview.cycle_days > 0 ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-xs text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />
            <div className="space-y-0.5">
              <p className="font-medium text-ink">
                {preview.remaining_days} of {preview.cycle_days} days remaining in current billing cycle
              </p>
              {preview.proration_formula ? (
                <p className="text-muted">{preview.proration_formula}</p>
              ) : hasProration ? (
                <p className="text-muted">
                  Unused credit calculated proportionally for {preview.remaining_days}/{preview.cycle_days} remaining days.
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Breakdown Lines */}
        <div className="space-y-2 border-t border-line pt-3 text-sm">
          <div className="flex items-center justify-between text-ink">
            <span>
              {preview.target_plan.name} ({titleCase(preview.billing_cycle)})
            </span>
            <span className="font-medium tabular-nums">
              {formatCurrency(preview.list_price, activeCurrency)}
            </span>
          </div>

          {hasProration ? (
            <div className="flex items-center justify-between text-[#177245]">
              <span>
                Unused Plan Credit ({preview.remaining_days}/{preview.cycle_days} days)
              </span>
              <span className="font-medium tabular-nums">
                -{formatCurrency(preview.proration_credit, activeCurrency)}
              </span>
            </div>
          ) : null}

          {hasDiscount ? (
            <div className="flex items-center justify-between text-[#177245]">
              <span>Discount</span>
              <span className="font-medium tabular-nums">
                -{formatCurrency(preview.discount_amount, activeCurrency)}
              </span>
            </div>
          ) : null}

          {hasTax ? (
            <div className="flex items-center justify-between text-muted">
              <span>
                Tax{preview.tax_rate ? ` (${preview.tax_rate}%)` : ''}
              </span>
              <span className="font-medium tabular-nums text-ink">
                {formatCurrency(preview.tax_amount, activeCurrency)}
              </span>
            </div>
          ) : null}

          <div className="flex items-center justify-between border-t border-line pt-3 text-base font-bold text-ink">
            <span>Total Payable Today</span>
            <span className="tabular-nums text-forest">
              {formatCurrency(preview.total_payable, activeCurrency)}
            </span>
          </div>
        </div>

        {/* Dates */}
        <div className="grid grid-cols-1 gap-2 rounded-lg border border-line bg-canvas/30 p-3 text-xs sm:grid-cols-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-muted" />
            <div>
              <span className="text-muted">Effective Date: </span>
              <span className="font-semibold text-ink">{formatDate(preview.effective_at)}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-muted" />
            <div>
              <span className="text-muted">Next Renewal: </span>
              <span className="font-semibold text-ink">{formatDate(preview.renewal_date)}</span>
            </div>
          </div>
        </div>

        {/* No payment required indicator */}
        {!preview.requires_payment ? (
          <div className="flex items-center gap-2 rounded-lg border border-[#C7E9D3] bg-[#E7F5EC] px-3.5 py-2.5 text-xs font-medium text-[#177245]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>No immediate payment is required for this plan change.</span>
          </div>
        ) : null}

        {/* Limit Warnings (e.g. Downgrade Warnings) */}
        {hasWarnings ? (
          <div className="space-y-1.5 rounded-lg border border-[#F0DCB8] bg-[#FCF3E3] px-3.5 py-3 text-xs text-[#966213]">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Plan Limit Warnings</span>
            </div>
            <ul className="list-disc space-y-1 pl-5">
              {preview.limit_warnings.map((warning, idx) => (
                <li key={idx}>{warning}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
