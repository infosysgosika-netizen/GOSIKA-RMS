import { cn } from '@/lib/utils'

export interface FilterTabItem {
  value: string
  label: string
  count?: number
}

export function FilterTabs({
  items,
  value,
  onChange,
  className,
}: {
  items: FilterTabItem[]
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  return (
    <div
      role="tablist"
      aria-label="Filter by status"
      className={cn(
        'inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-line bg-[#FAFBF8] p-1',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.value === value
        return (
          <button
            key={item.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/30',
              active ? 'bg-surface text-forest shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            {item.label}
            {typeof item.count === 'number' ? (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none',
                  active ? 'bg-soft text-forest' : 'bg-line/70 text-muted',
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

export function UsageMeter({
  label,
  used,
  limit,
  suffix,
}: {
  label: string
  used: number
  limit: number | null | undefined
  suffix?: string
}) {
  const hasLimit = typeof limit === 'number' && limit > 0
  const percent = hasLimit ? Math.min(100, Math.round((used / limit) * 100)) : 0
  const over = hasLimit && used > limit

  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-[13px]">
        <span className="font-medium text-ink">{label}</span>
        <span className="tabular-nums text-muted">
          {used.toLocaleString()}
          {hasLimit ? ` / ${limit.toLocaleString()}` : ' · Unlimited'}
          {suffix ? ` ${suffix}` : ''}
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-line/70">
        <div
          className={cn(
            'h-full rounded-full transition-all',
            !hasLimit
              ? 'bg-forest/40'
              : over
                ? 'bg-danger'
                : percent >= 80
                  ? 'bg-accent'
                  : 'bg-forest',
          )}
          style={{ width: hasLimit ? `${Math.max(percent, 2)}%` : '100%' }}
        />
      </div>
      {over ? (
        <p className="mt-1 text-[11px] font-medium text-danger">Limit exceeded</p>
      ) : null}
    </div>
  )
}

export function InfoRow({
  label,
  value,
  className,
}: {
  label: string
  value: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex items-start justify-between gap-4 py-2.5', className)}>
      <span className="shrink-0 text-xs text-muted">{label}</span>
      <span className="min-w-0 text-right text-[13px] font-medium text-ink">{value}</span>
    </div>
  )
}

export function MetricTile({
  label,
  value,
  hint,
}: {
  label: string
  value: React.ReactNode
  hint?: string
}) {
  return (
    <div className="rounded-lg border border-line bg-[#FAFBF8] px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold tracking-[-0.01em] text-ink">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted">{hint}</p> : null}
    </div>
  )
}
