import {
  Check,
  ChefHat,
  Clock3,
  Play,
  QrCode,
  ShoppingBag,
  Truck,
  User,
  Utensils,
} from 'lucide-react'
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui'
import { cn, formatDateTime, titleCase } from '@/lib/utils'
import type { KitchenTicket, KitchenTicketItem } from '@/modules/kitchen/types'
import type { OrderType } from '@/types'
import type { KitchenTicketAction } from './KitchenTicketCard'
import {
  URGENCY_STYLES,
  elapsedSeconds,
  formatElapsed,
  itemIsComplete,
  orderTypeLabel,
  urgencyFor,
} from './ticket-utils'

const TYPE_ICONS: Record<OrderType, typeof Utensils> = {
  dine_in: Utensils,
  takeaway: ShoppingBag,
  delivery: Truck,
  qr: QrCode,
}

interface KitchenTicketDialogProps {
  ticket: KitchenTicket | null
  now: number
  pendingAction: KitchenTicketAction | null
  completingItemIds: Set<number>
  onClose: () => void
  onAccept: (ticket: KitchenTicket) => void
  onStart: (ticket: KitchenTicket) => void
  onReady: (ticket: KitchenTicket) => void
  onCompleteItem: (ticket: KitchenTicket, item: KitchenTicketItem) => void
}

export function KitchenTicketDialog({
  ticket,
  now,
  pendingAction,
  completingItemIds,
  onClose,
  onAccept,
  onStart,
  onReady,
  onCompleteItem,
}: KitchenTicketDialogProps) {
  if (!ticket) return null

  const seconds = elapsedSeconds(ticket.created_at, now)
  const urgency = urgencyFor(seconds)
  const style = URGENCY_STYLES[urgency]
  const TypeIcon = TYPE_ICONS[ticket.type] ?? Utensils
  const isServed = ticket.status === 'served'
  const canCompleteItems = ticket.status === 'preparing'

  return (
    <Dialog open={Boolean(ticket)} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent
        size="lg"
        className="border-white/10 bg-forest-900 text-white"
      >
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="text-white">{ticket.order_number}</DialogTitle>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-md bg-white/[0.08] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white/75',
                style.timer,
              )}
            >
              <Clock3 className="h-3 w-3" /> {formatElapsed(seconds)} · {style.label}
            </span>
          </div>
          <DialogDescription className="text-white/50">
            Full ticket · {titleCase(ticket.status)}
            {ticket.ready_at ? ` · Ready ${formatDateTime(ticket.ready_at)}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/35">Order type</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-white">
              <TypeIcon className="h-3.5 w-3.5 text-lime" /> {orderTypeLabel(ticket.type)}
            </p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/35">
              {ticket.type === 'dine_in' ? 'Table' : 'Customer'}
            </p>
            <p className="mt-1 truncate text-sm font-semibold text-white">
              {ticket.type === 'dine_in'
                ? ticket.table
                  ? `Table ${ticket.table.number}`
                  : 'No table'
                : ticket.customer?.name ?? 'Walk-in'}
            </p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/35">Placed</p>
            <p className="mt-1 truncate text-sm font-semibold text-white">
              {formatDateTime(ticket.created_at)}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {ticket.items.map((item) => {
            const complete = itemIsComplete(item)
            return (
              <div
                key={item.id}
                className={cn(
                  'flex items-start gap-3 rounded-lg border border-white/[0.07] bg-white/[0.035] px-3 py-2.5',
                  complete && 'opacity-60',
                )}
              >
                {canCompleteItems ? (
                  <button
                    type="button"
                    disabled={complete || completingItemIds.has(item.id)}
                    onClick={() => {
                      if (!complete && !completingItemIds.has(item.id)) onCompleteItem(ticket, item)
                    }}
                    aria-label={complete ? `${item.product_name} complete` : `Mark ${item.product_name} complete`}
                    className={cn(
                      'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border transition-colors',
                      complete
                        ? 'border-lime/50 bg-lime/15 text-lime'
                        : 'border-white/20 text-transparent hover:border-lime/50 hover:text-lime/60',
                      completingItemIds.has(item.id) && 'animate-pulse',
                    )}
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </button>
                ) : (
                  <span
                    className={cn(
                      'mt-0.5 flex h-6 min-w-6 shrink-0 items-center justify-center rounded px-1 text-[11px] font-bold',
                      complete ? 'bg-lime/15 text-lime' : 'bg-white/[0.08] text-white/60',
                    )}
                  >
                    {complete ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : `×${item.quantity}`}
                  </span>
                )}
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white/10 text-white/50">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.product_name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Utensils className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <p className="text-sm font-semibold text-white">
                      {item.quantity}× {item.product_name}
                    </p>
                    {item.variant_name ? (
                      <span className="text-xs text-white/50">{item.variant_name}</span>
                    ) : null}
                    {item.station ? (
                      <span className="rounded bg-white/[0.07] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white/40">
                        {item.station}
                      </span>
                    ) : null}
                  </div>
                  {item.modifiers.length ? (
                    <p className="mt-0.5 text-[12px] text-[#8CFFB0]/80">
                      {item.modifiers
                        .map((modifier) =>
                          modifier.quantity > 1
                            ? `${modifier.name} ×${modifier.quantity}`
                            : modifier.name,
                        )
                        .join(' · ')}
                    </p>
                  ) : null}
                  {item.notes ? (
                    <p className="mt-1 rounded bg-[#F5C96B]/10 px-2 py-1 text-[12px] font-medium text-[#F5C96B]">
                      Note: {item.notes}
                    </p>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>

        {ticket.notes ? (
          <div className="mt-4 rounded-lg border border-[#F5C96B]/25 bg-[#F5C96B]/10 px-3 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[#F5C96B]/70">
              Order note
            </p>
            <p className="mt-1 text-sm font-medium text-[#F5C96B]">{ticket.notes}</p>
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="text-[11px] text-white/45">
            {ticket.waiter ? (
              <span className="flex items-center gap-1">
                <User className="h-3 w-3" /> Served by {ticket.waiter.name}
              </span>
            ) : (
              <span>Payment · {titleCase(ticket.payment_status)}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {ticket.status === 'pending' ? (
              <Button
                loading={pendingAction === 'accept'}
                onClick={() => onAccept(ticket)}
                className="bg-lime text-forest-950 hover:bg-[#7CFF33] focus-visible:ring-lime/50 focus-visible:ring-offset-forest-900"
              >
                <Check className="h-4 w-4" /> Accept ticket
              </Button>
            ) : null}
            {ticket.status === 'confirmed' ? (
              <Button
                loading={pendingAction === 'start'}
                onClick={() => onStart(ticket)}
                className="bg-lime text-forest-950 hover:bg-[#7CFF33] focus-visible:ring-lime/50 focus-visible:ring-offset-forest-900"
              >
                <Play className="h-4 w-4" /> Start preparing
              </Button>
            ) : null}
            {ticket.status === 'preparing' ? (
              <Button
                loading={pendingAction === 'ready'}
                onClick={() => onReady(ticket)}
                className="bg-lime text-forest-950 hover:bg-[#7CFF33] focus-visible:ring-lime/50 focus-visible:ring-offset-forest-900"
              >
                <ChefHat className="h-4 w-4" /> Mark ready
              </Button>
            ) : null}
            {ticket.status === 'ready' || isServed ? (
              <span className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/60">
                {isServed ? 'Served — read only' : 'Ready — awaiting pickup'}
              </span>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
