import { cn, formatDateTime, titleCase } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import type { OrderStatus } from '@/types'
import type { OrderStatusHistoryEntry } from '@/modules/orders/types'

const DOT_COLORS: Record<string, string> = {
  pending: 'bg-warning',
  confirmed: 'bg-info',
  preparing: 'bg-warning',
  ready: 'bg-lime-dark',
  served: 'bg-forest',
  completed: 'bg-[#177245]',
  cancelled: 'bg-danger',
}

interface OrderStatusTimelineProps {
  history?: OrderStatusHistoryEntry[]
  currentStatus: OrderStatus
  createdAt: string
}

export function OrderStatusTimeline({ history, currentStatus, createdAt }: OrderStatusTimelineProps) {
  const entries =
    history && history.length > 0
      ? history
          .map((entry) => ({
            status: entry.status ?? entry.to_status ?? currentStatus,
            note: entry.note ?? null,
            at: entry.created_at,
            by: entry.user?.name ?? entry.changed_by?.name ?? null,
          }))
          .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      : [{ status: currentStatus, note: null, at: createdAt, by: null }]

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Status timeline</CardTitle>
          <p className="mt-0.5 text-xs text-muted">Every transition is stamped and attributed.</p>
        </div>
      </CardHeader>
      <CardContent>
        <ol className="relative space-y-0">
          {entries.map((entry, index) => (
            <li key={`${entry.status}-${entry.at}-${index}`} className="relative flex gap-3 pb-5 last:pb-0">
              {index < entries.length - 1 ? (
                <span className="absolute left-[5px] top-3 h-full w-px bg-line" aria-hidden />
              ) : null}
              <span
                className={cn(
                  'relative mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-surface',
                  DOT_COLORS[entry.status] ?? 'bg-muted',
                )}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-ink">{titleCase(entry.status)}</p>
                  <span className="text-[11px] text-muted">{formatDateTime(entry.at)}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted">
                  {entry.by ? `by ${entry.by}` : 'System'}
                </p>
                {entry.note ? (
                  <p className="mt-1.5 rounded-md border border-line bg-[#FAFBF8] px-2.5 py-1.5 text-xs italic text-muted">
                    “{entry.note}”
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}
