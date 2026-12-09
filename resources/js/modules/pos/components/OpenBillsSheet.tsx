import { useMemo, useState } from 'react'
import { Clock3, Play, ReceiptText, Search, ShoppingBag, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { EmptyState, ErrorState, Spinner } from '@/components/ui/states'
import { formatCurrency, formatDateTime, titleCase } from '@/lib/utils'
import type { Order } from '@/types'
import { StatusBadge } from '@/components/ui/status-badge'

interface OpenBillsSheetProps {
  open: boolean
  onClose: () => void
  orders: Order[]
  currency: string
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  onResume: (id: number) => void
  resumingId: number | null
}

export function OpenBillsSheet({
  open,
  onClose,
  orders,
  currency,
  loading,
  error,
  onRetry,
  onResume,
  resumingId,
}: OpenBillsSheetProps) {
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return orders
    return orders.filter((order) =>
      [order.order_number, order.customer?.name, order.table?.number, order.table?.name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    )
  }, [orders, search])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Open bills"
    >
      <button
        type="button"
        aria-label="Close open bills"
        className="absolute inset-0 bg-forest-950/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative flex h-full w-full max-w-md animate-slide-in-right flex-col border-l border-line bg-surface shadow-pop">
        <div className="shrink-0 border-b border-line px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                <ReceiptText className="h-4 w-4 text-forest" /> Open bills
              </h2>
              <p className="mt-0.5 text-[11px] text-muted">
                Unpaid and partially paid bills from this branch.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-canvas hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search bill, table or customer…"
              className="h-10 pl-8 text-[12px]"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] scrollbar-thin">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Spinner />
            </div>
          ) : error ? (
            <ErrorState
              title="Could not load open bills"
              description="Check the connection and try again."
              onRetry={onRetry}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<ReceiptText />}
              title={search ? 'No matching bills' : 'No open bills'}
              description={
                search
                  ? 'Try a different bill number, table or customer name.'
                  : 'Every unpaid bill in this branch will appear here.'
              }
            />
          ) : (
            <ul className="space-y-2.5">
              {filtered.map((order) => {
                const resuming = resumingId === order.id
                const balance = Math.max(
                  0,
                  Number(order.total) - Number(order.paid_amount ?? 0),
                )
                return (
                  <li
                    key={order.id}
                    className="rounded-xl border border-line bg-surface p-4 shadow-[0_1px_1px_rgba(16,42,36,0.02)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13px] font-semibold text-ink">{order.order_number}</p>
                          <StatusBadge status={order.payment_status} />
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                          <span className="inline-flex items-center gap-1">
                            <ShoppingBag className="h-3 w-3" /> {titleCase(order.type)}
                          </span>
                          {order.table ? (
                            <span>· {order.table.name || `Table ${order.table.number}`}</span>
                          ) : null}
                          {order.customer?.name ? <span>· {order.customer.name}</span> : null}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[13px] font-semibold text-ink">
                          {formatCurrency(balance, currency)}
                        </p>
                        <p className="text-[10px] text-muted">balance due</p>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <ReceiptText className="h-3 w-3" /> {order.items_count ?? order.items?.length ?? 0} items
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3 w-3" /> {formatDateTime(order.created_at)}
                      </span>
                      {Number(order.paid_amount) > 0 ? (
                        <Badge variant="warning">
                          Paid {formatCurrency(order.paid_amount, currency)}
                        </Badge>
                      ) : null}
                    </div>

                    <Button
                      size="sm"
                      variant="primary"
                      className="mt-3 min-h-[42px] w-full"
                      loading={resuming}
                      onClick={() => onResume(order.id)}
                    >
                      <Play className="h-3.5 w-3.5" /> Resume bill
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
