import { Users, Wallet } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import type { TableStatus } from '@/types'
import type { TableRecord } from '@/modules/tables/types'
import { TableQrCode } from '@/modules/tables/components/TableQrCode'

export const TABLE_STATUS_META: Record<
  TableStatus,
  { label: string; bar: string; border: string; surface: string; dot: string; text: string; ring: string }
> = {
  available: {
    label: 'Available',
    bar: 'bg-[#3E9B63]',
    border: 'border-[#CFE9D8]',
    surface: 'bg-[#F7FCF8]',
    dot: 'bg-[#2F855A]',
    text: 'text-[#177245]',
    ring: 'ring-[#CFE9D8]',
  },
  occupied: {
    label: 'Occupied',
    bar: 'bg-accent',
    border: 'border-[#F4D3BC]',
    surface: 'bg-[#FFF9F4]',
    dot: 'bg-accent',
    text: 'text-accent-600',
    ring: 'ring-[#FED7AA]',
  },
  reserved: {
    label: 'Reserved',
    bar: 'bg-[#3B82F6]',
    border: 'border-[#CFE0F7]',
    surface: 'bg-[#F6FAFF]',
    dot: 'bg-[#2563EB]',
    text: 'text-[#2563EB]',
    ring: 'ring-[#CFE0F7]',
  },
  cleaning: {
    label: 'Cleaning',
    bar: 'bg-[#D69E2E]',
    border: 'border-[#F0DCB8]',
    surface: 'bg-[#FFFBF2]',
    dot: 'bg-[#B7791F]',
    text: 'text-[#966213]',
    ring: 'ring-[#F0DCB8]',
  },
}

export function TableCard({
  table,
  currency,
  onClick,
}: {
  table: TableRecord
  currency: string
  onClick: () => void
}) {
  const meta = TABLE_STATUS_META[table.status] ?? TABLE_STATUS_META.available

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group relative flex min-h-[166px] flex-col overflow-hidden rounded-xl border p-4 text-left shadow-card transition-all hover:-translate-y-0.5 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2',
        meta.border,
        meta.surface,
        meta.ring,
      )}
    >
      <span className={cn('absolute inset-x-0 top-0 h-[3px]', meta.bar)} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold leading-tight text-ink">
            {table.name || `Table ${table.number}`}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-muted">#{table.number}</p>
        </div>
        <span className={cn('mt-1 inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.05em]', meta.text)}>
          <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
          {meta.label}
        </span>
      </div>

      <div className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] text-muted">
        <Users className="h-3.5 w-3.5" /> {table.capacity} seats
        {table.waiter_name ? <span className="truncate">· {table.waiter_name}</span> : null}
      </div>

      <div className="mt-auto flex items-center gap-2 pt-3">
        <div className="min-w-0 flex-1">
          {table.active_order ? (
            <div className="rounded-lg border border-line/80 bg-surface/85 px-2.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[11px] font-semibold text-ink">
                  {table.active_order.order_number}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold tabular-nums text-ink">
                  <Wallet className="h-3 w-3 text-muted" />
                  {formatCurrency(table.active_order.total, currency)}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] capitalize text-muted">
                {table.active_order.status.replace('_', ' ')}
              </p>
            </div>
          ) : (
            <div className="flex h-[58px] items-center justify-center rounded-lg border border-dashed border-line/90 text-[11px] text-muted/80">
              {table.status === 'available' ? 'Ready for guests' : 'No active order'}
            </div>
          )}
        </div>
        {table.qr_url ? (
          <TableQrCode
            url={table.qr_url}
            label={table.name || `Table ${table.number}`}
            size={58}
          />
        ) : (
          <div
            role="img"
            aria-label={`QR code for ${table.name || `Table ${table.number}`} unavailable`}
            className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-md border border-dashed border-line px-1 text-center text-[9px] text-muted"
          >
            QR unavailable
          </div>
        )}
      </div>
    </button>
  )
}
