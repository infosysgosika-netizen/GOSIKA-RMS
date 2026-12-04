import {
  Check,
  CheckCheck,
  ChefHat,
  Clock3,
  Flame,
  Play,
  QrCode,
  ShoppingBag,
  Truck,
  User,
  Utensils,
} from 'lucide-react'
import { Button } from '@/components/ui'
import { cn, titleCase } from '@/lib/utils'
import type { KitchenTicket, KitchenTicketItem } from '@/modules/kitchen/types'
import type { OrderType } from '@/types'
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

export type KitchenTicketAction = 'accept' | 'start' | 'ready'

interface KitchenTicketCardProps {
  ticket: KitchenTicket
  items: KitchenTicketItem[]
  now: number
  pendingAction: KitchenTicketAction | null
  completingItemIds: Set<number>
  onOpen: (ticket: KitchenTicket) => void
  onAccept: (ticket: KitchenTicket) => void
  onStart: (ticket: KitchenTicket) => void
  onReady: (ticket: KitchenTicket) => void
  onCompleteItem: (ticket: KitchenTicket, item: KitchenTicketItem) => void
}

export function KitchenTicketCard({
  ticket,
  items,
  now,
  pendingAction,
  completingItemIds,
  onOpen,
  onAccept,
  onStart,
  onReady,
  onCompleteItem,
}: KitchenTicketCardProps) {
  const seconds = elapsedSeconds(ticket.created_at, now)
  const urgency = urgencyFor(seconds)
  const style = URGENCY_STYLES[urgency]
  const TypeIcon = TYPE_ICONS[ticket.type] ?? Utensils
  const isServed = ticket.status === 'served'
  const isReady = ticket.status === 'ready' || isServed
  const canCompleteItems = ticket.status === 'preparing'
  const hiddenCount = Math.max(0, ticket.items.length - items.length)

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onOpen(ticket)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpen(ticket)
        }
      }}
      className={cn(
        'group flex cursor-pointer flex-col rounded-xl border border-white/10 border-l-4 bg-[#102A24] p-4 outline-none transition-colors hover:border-white/20 focus-visible:ring-2 focus-visible:ring-lime/50',
        style.border,
        style.glow,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-lg font-bold leading-none tracking-tight text-white">
              {ticket.order_number}
            </span>
            {isServed ? (
              <span className="rounded bg-forest-700 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/80">
                Served
              </span>
            ) : null}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.07] px-1.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white/75">
              <TypeIcon className="h-3 w-3" />
              {orderTypeLabel(ticket.type)}
            </span>
            {ticket.type === 'dine_in' && ticket.table ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.07] px-1.5 py-1 text-[10px] font-semibold text-white/75">
                Table {ticket.table.number}
                {ticket.table.name ? ` · ${ticket.table.name}` : ''}
              </span>
            ) : null}
            {ticket.priority && ticket.priority !== 'normal' ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#FF5A4E]/15 px-1.5 py-1 text-[10px] font-semibold uppercase text-[#FF9A93]">
                <Flame className="h-3 w-3" /> {titleCase(ticket.priority)}
              </span>
            ) : null}
          </div>
        </div>
        <div className={cn('shrink-0 text-right', style.timer)}>
          <p className="flex items-center justify-end gap-1 font-mono text-xl font-semibold tabular-nums leading-none">
            <Clock3 className="h-3.5 w-3.5" />
            {formatElapsed(seconds)}
          </p>
          <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.14em] opacity-70">
            {style.label}
          </p>
        </div>
      </div>

      <div className="mt-3 space-y-1 border-t border-white/[0.07] pt-3">
        {items.map((item) => {
          const complete = itemIsComplete(item)
          return (
            <div key={item.id} className="flex items-start gap-2 text-[13px] leading-snug text-white/85">
              {canCompleteItems ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    if (!complete && !completingItemIds.has(item.id)) onCompleteItem(ticket, item)
                  }}
                  disabled={complete || completingItemIds.has(item.id)}
                  aria-label={complete ? `${item.product_name} complete` : `Mark ${item.product_name} complete`}
                  className={cn(
                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors',
                    complete
                      ? 'border-lime/50 bg-lime/15 text-lime'
                      : 'border-white/20 text-transparent hover:border-lime/50 hover:text-lime/60',
                    completingItemIds.has(item.id) && 'animate-pulse',
                  )}
                >
                  <Check className="h-3 w-3" strokeWidth={3} />
                </button>
              ) : (
                <span
                  className={cn(
                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold',
                    complete ? 'bg-lime/15 text-lime' : 'bg-white/[0.07] text-white/60',
                  )}
                >
                  {complete ? <Check className="h-3 w-3" strokeWidth={3} /> : item.quantity}
                </span>
              )}
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white/10 text-white/50">
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.product_name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Utensils className="h-4 w-4" />
                )}
              </div>
              <div className={cn('min-w-0 flex-1', complete && 'opacity-55')}>
                <p className={cn('font-semibold text-white', item.quantity > 1 && canCompleteItems && 'pl-0')}>
                  {canCompleteItems ? `${item.quantity}× ` : ''}
                  {item.product_name}
                  {item.variant_name ? (
                    <span className="ml-1 font-normal text-white/55">({item.variant_name})</span>
                  ) : null}
                </p>
                {item.modifiers.length ? (
                  <p className="text-[11px] text-[#8CFFB0]/80">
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
                  <p className="mt-0.5 text-[11px] font-medium text-[#F5C96B]">“{item.notes}”</p>
                ) : null}
              </div>
            </div>
          )
        })}
        {hiddenCount > 0 ? (
          <p className="pl-7 text-[11px] font-medium text-white/40">
            +{hiddenCount} more item{hiddenCount === 1 ? '' : 's'} at another station
          </p>
        ) : null}
        {items.length === 0 ? (
          <p className="text-[12px] text-white/45">No items assigned to this station.</p>
        ) : null}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-3">
        <div className="min-w-0 text-[11px] text-white/45">
          {ticket.waiter ? (
            <p className="flex items-center gap-1 truncate">
              <User className="h-3 w-3" /> {ticket.waiter.name}
            </p>
          ) : ticket.customer?.name ? (
            <p className="truncate">{ticket.customer.name}</p>
          ) : (
            <p className="uppercase tracking-wide">{titleCase(ticket.payment_status)}</p>
          )}
          {ticket.notes ? (
            <p className="mt-1 line-clamp-2 text-[11px] text-[#F5C96B]">{ticket.notes}</p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2" onClick={(event) => event.stopPropagation()}>
          {ticket.status === 'pending' ? (
            <Button
              size="sm"
              loading={pendingAction === 'accept'}
              onClick={() => onAccept(ticket)}
              className="h-9 bg-lime px-4 font-semibold text-forest-950 hover:bg-[#7CFF33] focus-visible:ring-lime/50 focus-visible:ring-offset-forest-950"
            >
              <CheckCheck className="h-4 w-4" /> Accept
            </Button>
          ) : null}
          {ticket.status === 'confirmed' ? (
            <Button
              size="sm"
              loading={pendingAction === 'start'}
              onClick={() => onStart(ticket)}
              className="h-9 bg-lime px-4 font-semibold text-forest-950 hover:bg-[#7CFF33] focus-visible:ring-lime/50 focus-visible:ring-offset-forest-950"
            >
              <Play className="h-4 w-4" /> Start
            </Button>
          ) : null}
          {ticket.status === 'preparing' ? (
            <Button
              size="sm"
              loading={pendingAction === 'ready'}
              onClick={() => onReady(ticket)}
              className="h-9 bg-lime px-4 font-semibold text-forest-950 hover:bg-[#7CFF33] focus-visible:ring-lime/50 focus-visible:ring-offset-forest-950"
            >
              <ChefHat className="h-4 w-4" /> Mark ready
            </Button>
          ) : null}
          {isReady ? (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.07] px-2 py-1.5 text-[11px] font-semibold text-white/60">
              {isServed ? <CheckCheck className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}
              {isServed ? 'Collected' : 'Awaiting pickup'}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  )
}
