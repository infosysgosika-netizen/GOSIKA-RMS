import type { OrderType } from '@/types'
import type { KitchenTicket, KitchenTicketItem } from '@/modules/kitchen/types'

export type TicketUrgency = 'fresh' | 'aging' | 'overdue'

export function elapsedSeconds(createdAt: string, now: number): number {
  const created = new Date(createdAt).getTime()
  if (!Number.isFinite(created)) return 0
  return Math.max(0, Math.floor((now - created) / 1000))
}

export function formatElapsed(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function urgencyFor(totalSeconds: number): TicketUrgency {
  if (totalSeconds >= 20 * 60) return 'overdue'
  if (totalSeconds >= 10 * 60) return 'aging'
  return 'fresh'
}

export const URGENCY_STYLES: Record<
  TicketUrgency,
  { border: string; timer: string; glow: string; dot: string; label: string }
> = {
  fresh: {
    border: 'border-l-[#FFD21A]',
    timer: 'text-[#8CFFB0]',
    glow: 'shadow-[0_0_0_1px_rgba(94,255,0,0.08)]',
    dot: 'bg-[#FFD21A]',
    label: 'Fresh',
  },
  aging: {
    border: 'border-l-[#F5B547]',
    timer: 'text-[#F5C96B]',
    glow: 'shadow-[0_0_0_1px_rgba(245,181,71,0.1)]',
    dot: 'bg-[#F5B547]',
    label: 'Aging',
  },
  overdue: {
    border: 'border-l-[#FF5A4E]',
    timer: 'text-[#FF8B82]',
    glow: 'shadow-[0_0_0_1px_rgba(255,90,78,0.16)]',
    dot: 'bg-[#FF5A4E]',
    label: 'Overdue',
  },
}

export const ORDER_TYPE_LABEL: Record<OrderType, string> = {
  dine_in: 'Dine-in',
  takeaway: 'Takeaway',
  delivery: 'Delivery',
  qr: 'QR order',
}

export function orderTypeLabel(type: OrderType): string {
  return ORDER_TYPE_LABEL[type] ?? 'Dine-in'
}

export function itemStation(item: KitchenTicketItem): string | null {
  if (!item.station) return null
  return item.station.trim().toLowerCase()
}

export function ticketHasStation(ticket: KitchenTicket, station: string): boolean {
  if (station === 'all') return true
  return ticket.items.some((item) => itemStation(item) === station)
}

export function itemIsComplete(item: KitchenTicketItem): boolean {
  return Boolean(item.is_completed || item.completed_at || item.status === 'ready' || item.status === 'served')
}

export function formatMinutesLabel(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return '—'
  const rounded = Math.max(0, Math.round(minutes))
  if (rounded < 60) return `${rounded}m`
  const hours = Math.floor(rounded / 60)
  const remainder = rounded % 60
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`
}
