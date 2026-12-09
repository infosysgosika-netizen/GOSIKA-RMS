import { useState } from 'react'
import {
  Clock3,
  Pause,
  Play,
  ReceiptText,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState, ErrorState, Spinner } from '@/components/ui/states'
import { formatCurrency, formatDateTime, titleCase } from '@/lib/utils'
import type { HeldOrder } from '@/modules/pos/types'

interface HeldOrdersSheetProps {
  open: boolean
  onClose: () => void
  orders: HeldOrder[]
  currency: string
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  onResume: (id: number) => void
  resumingId: number | null
  onDiscard: (id: number) => void
  discardingId: number | null
}

export function HeldOrdersSheet({
  open,
  onClose,
  orders,
  currency,
  loading,
  error,
  onRetry,
  onResume,
  resumingId,
  onDiscard,
  discardingId,
}: HeldOrdersSheetProps) {
  const [discardId, setDiscardId] = useState<number | null>(null)
  const discardOrder = orders.find((order) => order.id === discardId) ?? null

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Held orders"
    >
      <button
        type="button"
        aria-label="Close held orders"
        className="absolute inset-0 bg-forest-950/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative flex h-full w-full max-w-md animate-slide-in-right flex-col border-l border-line bg-surface shadow-pop">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
              <Pause className="h-4 w-4 text-forest" /> Held orders
            </h2>
            <p className="mt-0.5 text-[11px] text-muted">
              Resume a parked cart to continue where the cashier left off.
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

        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] scrollbar-thin">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Spinner />
            </div>
          ) : error ? (
            <ErrorState
              title="Could not load held orders"
              description="Check the connection and try again."
              onRetry={onRetry}
            />
          ) : orders.length === 0 ? (
            <EmptyState
              icon={<Pause />}
              title="No held orders"
              description="Use Hold order from the cart to park a bill during a busy service."
            />
          ) : (
            <ul className="space-y-2.5">
              {orders.map((order) => {
                const isResuming = resumingId === order.id
                const isDiscarding = discardingId === order.id
                return (
                  <li
                    key={order.id}
                    className="rounded-xl border border-line bg-surface p-4 shadow-[0_1px_1px_rgba(16,42,36,0.02)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13px] font-semibold text-ink">{order.order_number}</p>
                          <Badge variant="warning" dot>
                            Held
                          </Badge>
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                          <span className="inline-flex items-center gap-1">
                            <ShoppingBag className="h-3 w-3" />
                            {titleCase(order.type)}
                          </span>
                          {order.table ? (
                            <span>
                              · {order.table.name || `Table ${order.table.number}`}
                            </span>
                          ) : null}
                          {order.customer?.name ? <span>· {order.customer.name}</span> : null}
                        </p>
                      </div>
                      <p className="shrink-0 text-right text-[13px] font-semibold text-ink">
                        {formatCurrency(order.total, currency)}
                      </p>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <ReceiptText className="h-3 w-3" /> {order.items_count ?? order.items?.length ?? 0} items
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3 w-3" /> {formatDateTime(order.held_at ?? order.created_at)}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="primary"
                        className="min-h-[42px] flex-1"
                        loading={isResuming}
                        disabled={isDiscarding}
                        onClick={() => onResume(order.id)}
                      >
                        <Play className="h-3.5 w-3.5" /> Resume
                      </Button>
                      <Button
                        size="sm"
                        variant="danger-soft"
                        className="min-h-[42px]"
                        loading={isDiscarding}
                        disabled={isResuming}
                        onClick={() => setDiscardId(order.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Discard
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={discardId !== null}
        onOpenChange={(open) => {
          if (!open) setDiscardId(null)
        }}
        title="Discard held order?"
        description={
          discardOrder
            ? `${discardOrder.order_number} will be cancelled and removed from the held list. This cannot be undone.`
            : 'This held order will be cancelled.'
        }
        confirmLabel="Discard order"
        loading={discardingId === discardId}
        onConfirm={() => {
          if (discardId !== null) {
            onDiscard(discardId)
            setDiscardId(null)
          }
        }}
      />
    </div>
  )
}
