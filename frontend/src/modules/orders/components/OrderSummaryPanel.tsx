import { Badge, Card, CardContent, CardHeader, CardTitle, StatusBadge } from '@/components/ui'
import { cn, formatCurrency } from '@/lib/utils'
import type { Order } from '@/types'

export function OrderSummaryPanel({ order, currency }: { order: Order; currency: string }) {
  const balance = Number(order.total) - Number(order.paid_amount)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Bill summary</CardTitle>
        <StatusBadge status={order.payment_status} />
      </CardHeader>
      <CardContent className="space-y-2.5">
        <SummaryRow label="Subtotal" value={formatCurrency(order.subtotal, currency)} />
        <SummaryRow
          label="Discount"
          value={Number(order.discount_amount) > 0 ? `− ${formatCurrency(order.discount_amount, currency)}` : formatCurrency(0, currency)}
          tone={Number(order.discount_amount) > 0 ? 'accent' : undefined}
        />
        <SummaryRow label="Tax" value={formatCurrency(order.tax_amount, currency)} />
        <SummaryRow label="Service charge" value={formatCurrency(order.service_charge, currency)} />

        <div className="my-1 border-t border-line" />

        <div className="flex items-end justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Total</p>
            <p className="mt-0.5 text-[26px] font-semibold leading-none tracking-[-0.02em] text-ink">
              {formatCurrency(order.total, currency)}
            </p>
          </div>
          <Badge variant="outline">{order.items_count ?? order.items?.length ?? 0} items</Badge>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-[#FAFBF8] p-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-muted">Paid</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#177245]">
              {formatCurrency(order.paid_amount, currency)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-muted">Balance</p>
            <p
              className={cn(
                'mt-0.5 text-sm font-semibold tabular-nums',
                balance > 0 ? 'text-danger' : 'text-ink',
              )}
            >
              {formatCurrency(Math.max(0, balance), currency)}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function SummaryRow({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'accent'
}) {
  return (
    <div className="flex items-center justify-between text-[13px]">
      <span className="text-muted">{label}</span>
      <span className={cn('font-medium tabular-nums text-ink', tone === 'accent' && 'text-accent-600')}>
        {value}
      </span>
    </div>
  )
}
