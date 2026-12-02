import { Inbox } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { KitchenTicket, KitchenTicketItem } from '@/modules/kitchen/types'
import {
  KitchenTicketCard,
  type KitchenTicketAction,
} from './KitchenTicketCard'

interface KitchenColumnProps {
  title: string
  description: string
  accent: string
  count: number
  tickets: KitchenTicket[]
  now: number
  stationFilter: string
  pendingActionFor: (ticket: KitchenTicket) => KitchenTicketAction | null
  completingItemIds: Set<number>
  onOpen: (ticket: KitchenTicket) => void
  onAccept: (ticket: KitchenTicket) => void
  onStart: (ticket: KitchenTicket) => void
  onReady: (ticket: KitchenTicket) => void
  onCompleteItem: (ticket: KitchenTicket, item: KitchenTicketItem) => void
}

export function KitchenColumn({
  title,
  description,
  accent,
  count,
  tickets,
  now,
  stationFilter,
  pendingActionFor,
  completingItemIds,
  onOpen,
  onAccept,
  onStart,
  onReady,
  onCompleteItem,
}: KitchenColumnProps) {
  return (
    <section className="flex h-full min-h-0 w-[320px] shrink-0 flex-col rounded-2xl border border-white/10 bg-white/[0.025] xl:w-auto xl:min-w-0 xl:flex-1">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className={cn('h-2.5 w-2.5 rounded-full', accent)} />
          <div>
            <h2 className="text-sm font-semibold tracking-wide text-white">{title}</h2>
            <p className="text-[10px] uppercase tracking-[0.12em] text-white/35">{description}</p>
          </div>
        </div>
        <span className="rounded-md bg-white/[0.07] px-2 py-1 font-mono text-sm font-semibold tabular-nums text-white/80">
          {count}
        </span>
      </header>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {tickets.length ? (
          tickets.map((ticket) => {
            const visibleItems =
              stationFilter === 'all'
                ? ticket.items
                : ticket.items.filter(
                    (item) => (item.station ?? '').trim().toLowerCase() === stationFilter,
                  )
            return (
              <KitchenTicketCard
                key={ticket.id}
                ticket={ticket}
                items={visibleItems}
                now={now}
                pendingAction={pendingActionFor(ticket)}
                completingItemIds={completingItemIds}
                onOpen={onOpen}
                onAccept={onAccept}
                onStart={onStart}
                onReady={onReady}
                onCompleteItem={onCompleteItem}
              />
            )
          })
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/10 px-4 py-12 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-white/35">
              <Inbox className="h-4 w-4" />
            </div>
            <p className="text-sm font-semibold text-white/65">No tickets</p>
            <p className="mt-1 max-w-[220px] text-[11px] leading-relaxed text-white/35">
              {description} will appear here automatically.
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
