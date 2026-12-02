import { Link } from 'react-router-dom'
import { ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  change?: number | null
  icon?: React.ReactNode
  href?: string
  tone?: 'default' | 'accent'
  className?: string
}

export function StatCard({ label, value, hint, change, icon, href, tone = 'default', className }: StatCardProps) {
  const positive = typeof change === 'number' && change > 0
  const negative = typeof change === 'number' && change < 0

  const inner = (
    <div
      className={cn(
        'card group relative flex h-full flex-col justify-between gap-4 overflow-hidden p-5 transition-all',
        href && 'hover:-translate-y-0.5 hover:border-forest/25 hover:shadow-pop',
        className,
      )}
    >
      {tone === 'accent' ? (
        <span className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-accent via-accent to-[#FF6F1C]" />
      ) : null}
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        {icon ? (
          <span
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-lg [&>svg]:h-4 [&>svg]:w-4',
              tone === 'accent' ? 'bg-accent-50 text-accent-600' : 'bg-soft text-forest',
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <div>
        <p className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-ink">{value}</p>
        <div className="mt-2.5 flex items-center gap-1.5 text-xs">
          {typeof change === 'number' ? (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 font-semibold',
                positive && 'text-[#177245]',
                negative && 'text-danger',
                !positive && !negative && 'text-muted',
              )}
            >
              {positive ? <ArrowUpRight className="h-3 w-3" /> : negative ? <ArrowDownRight className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
              {Math.abs(change).toFixed(1)}%
            </span>
          ) : null}
          {hint ? <span className="text-muted">{hint}</span> : null}
        </div>
      </div>
    </div>
  )

  return href ? (
    <Link to={href} className="block h-full">
      {inner}
    </Link>
  ) : (
    inner
  )
}
