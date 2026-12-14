import type { ReactNode } from 'react'
import { AlertTriangle, Infinity as InfinityIcon } from 'lucide-react'
import { cn, formatNumber } from '@/lib/utils'

export interface UsageLimitsBarProps {
  label: string
  used: number
  limit: number | null | undefined
  unit?: string
  icon?: ReactNode
  className?: string
}

export function UsageLimitsBar({ label, used, limit, unit, icon, className }: UsageLimitsBarProps) {
  const isUnlimited = limit === null || limit === undefined
  const safeUsed = Math.max(0, Number(used ?? 0))
  const safeLimit = isUnlimited ? 0 : Math.max(0, Number(limit))

  const isOverLimit = !isUnlimited && safeUsed > safeLimit
  const percent = isUnlimited
    ? 0
    : safeLimit > 0
      ? Math.min(100, Math.round((safeUsed / safeLimit) * 100))
      : safeUsed > 0
        ? 100
        : 0
  const isNearLimit = !isUnlimited && !isOverLimit && safeLimit > 0 && safeUsed / safeLimit >= 0.85

  const barColor = isOverLimit
    ? 'bg-forest'
    : isNearLimit
      ? 'bg-[#D97706]'
      : 'bg-[#177245]'

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex items-center gap-2 font-medium text-ink">
          {icon ? <span className="text-muted">{icon}</span> : null}
          <span>{label}</span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className={cn('font-semibold tabular-nums', isOverLimit ? 'text-forest' : 'text-ink')}>
            {formatNumber(safeUsed)}
            {unit ? ` ${unit}` : ''}
          </span>
          <span className="text-muted">/</span>
          {isUnlimited ? (
            <span className="inline-flex items-center gap-1 font-medium text-muted">
              <InfinityIcon className="h-3.5 w-3.5" />
              Unlimited
            </span>
          ) : (
            <span className="font-medium tabular-nums text-muted">
              {formatNumber(safeLimit)}
              {unit ? ` ${unit}` : ''}
            </span>
          )}
          {!isUnlimited ? (
            <span
              className={cn(
                'rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                isOverLimit
                  ? 'bg-[#FBEAE8] text-[#B03A2E]'
                  : isNearLimit
                    ? 'bg-[#FCF3E3] text-[#966213]'
                    : 'bg-[#F1F3F1] text-[#5B665F]',
              )}
            >
              {percent}%
            </span>
          ) : null}
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-canvas ring-1 ring-inset ring-line">
        {isUnlimited ? (
          <div className="h-full w-1/4 rounded-full bg-[#177245]/30" />
        ) : (
          <div
            className={cn('h-full rounded-full transition-all duration-300', barColor)}
            style={{ width: `${percent}%` }}
          />
        )}
      </div>

      {isOverLimit ? (
        <div className="flex items-center gap-1.5 text-xs font-medium text-forest">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            Over limit by {formatNumber(safeUsed - safeLimit)}
            {unit ? ` ${unit}` : ''}. Upgrade your plan or reduce usage.
          </span>
        </div>
      ) : isNearLimit ? (
        <div className="flex items-center gap-1.5 text-xs text-[#966213]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Approaching plan limit ({percent}% used).</span>
        </div>
      ) : null}
    </div>
  )
}
