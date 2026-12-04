import { Check, XCircle } from 'lucide-react'
import { cn, friendlyDate } from '@/lib/utils'

const STEPS = [
  { key: 'placed', label: 'Order placed', hint: 'Sent to the restaurant' },
  { key: 'confirmed', label: 'Confirmed', hint: 'Restaurant accepted your order' },
  { key: 'preparing', label: 'Preparing', hint: 'Your food is on the line' },
  { key: 'ready', label: 'Ready', hint: 'Ready for pickup or service' },
  { key: 'completed', label: 'Completed', hint: 'Order closed' },
] as const

const STATUS_INDEX: Record<string, number> = {
  pending: 0,
  new: 0,
  placed: 0,
  confirmed: 1,
  accepted: 1,
  preparing: 2,
  in_progress: 2,
  ready: 3,
  served: 3,
  completed: 4,
  done: 4,
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Waiting for confirmation',
  new: 'Waiting for confirmation',
  placed: 'Waiting for confirmation',
  confirmed: 'Confirmed by the restaurant',
  accepted: 'Confirmed by the restaurant',
  preparing: 'Being prepared',
  in_progress: 'Being prepared',
  ready: 'Ready for pickup',
  served: 'Served',
  completed: 'Completed',
  done: 'Completed',
  cancelled: 'Cancelled',
  canceled: 'Cancelled',
}

export function trackingStatusLabel(status: string): string {
  return STATUS_LABELS[status?.toLowerCase()] ?? 'Order in progress'
}

export function isTerminalStatus(status: string): boolean {
  return ['completed', 'cancelled', 'canceled', 'done'].includes(status?.toLowerCase())
}

interface StatusStepperProps {
  status: string
  placedAt: string | null
  confirmedAt: string | null
  preparingAt: string | null
  readyAt: string | null
  completedAt: string | null
  cancelledAt: string | null
}

export function StatusStepper({
  status,
  placedAt,
  confirmedAt,
  preparingAt,
  readyAt,
  completedAt,
  cancelledAt,
}: StatusStepperProps) {
  const normalized = status?.toLowerCase() ?? 'pending'
  const cancelled = normalized === 'cancelled' || normalized === 'canceled' || Boolean(cancelledAt)
  const activeIndex = STATUS_INDEX[normalized] ?? 0
  const timestamps = [placedAt, confirmedAt, preparingAt, readyAt, completedAt]

  return (
    <ol className="relative space-y-0">
      {STEPS.map((step, index) => {
        const isComplete = !cancelled && index < activeIndex
        const isCurrent = !cancelled && index === activeIndex
        const isFinal = index === STEPS.length - 1
        const timestamp = timestamps[index]

        return (
          <li key={step.key} className="relative flex gap-3.5 pb-5 last:pb-0">
            {!isFinal ? (
              <span
                aria-hidden
                className={cn(
                  'absolute left-[13px] top-7 h-[calc(100%-1.5rem)] w-0.5',
                  isComplete ? 'bg-[#3E8C68]' : 'bg-[#E4DCCD]',
                )}
              />
            ) : null}
            <span
              className={cn(
                'relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold',
                isComplete && 'border-[#3E8C68] bg-[#3E8C68] text-white',
                isCurrent && 'border-[#C91D24] bg-[#C91D24] text-white ring-4 ring-[#C91D24]/10',
                !isComplete && !isCurrent && 'border-[#DDD4C4] bg-[#F7F2E7] text-[#B0A797]',
              )}
            >
              {isComplete ? (
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              ) : isCurrent ? (
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#8CFFB0]" />
              ) : (
                index + 1
              )}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p
                  className={cn(
                    'text-sm font-semibold',
                    isComplete || isCurrent ? 'text-[#24352C]' : 'text-[#A1988B]',
                  )}
                >
                  {step.label}
                </p>
                {timestamp ? (
                  <p className="text-[10px] tabular-nums text-[#8A8378]">{friendlyDate(timestamp)}</p>
                ) : null}
              </div>
              <p
                className={cn(
                  'mt-0.5 text-[11px] leading-relaxed',
                  isCurrent ? 'text-[#6B746E]' : 'text-[#A1988B]',
                )}
              >
                {isCurrent ? trackingStatusLabel(normalized) : step.hint}
              </p>
            </div>
          </li>
        )
      })}

      {cancelled ? (
        <li className="flex gap-3.5 border-t border-[#E8E0D2] pt-5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#B03A2E] text-white">
            <XCircle className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#B03A2E]">Order cancelled</p>
            <p className="mt-0.5 text-[11px] text-[#8A8378]">
              {cancelledAt ? friendlyDate(cancelledAt) : 'This order was cancelled.'}
            </p>
          </div>
        </li>
      ) : null}
    </ol>
  )
}
