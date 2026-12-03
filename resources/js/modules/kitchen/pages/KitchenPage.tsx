import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ChefHat, RefreshCw, Timer, Volume2, VolumeX } from 'lucide-react'
import { toast } from 'sonner'
import { Button, ErrorState, Skeleton } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { cn, formatTime, titleCase } from '@/lib/utils'
import {
  acceptKitchenOrder,
  completeKitchenItem,
  fetchKitchenOrders,
  kitchenKeys,
  readyKitchenOrder,
  startKitchenOrder,
} from '@/modules/kitchen/api'
import { KitchenColumn } from '@/modules/kitchen/components/KitchenColumn'
import { KitchenTicketDialog } from '@/modules/kitchen/components/KitchenTicketDialog'
import type { KitchenTicketAction } from '@/modules/kitchen/components/KitchenTicketCard'
import { formatMinutesLabel, ticketHasStation } from '@/modules/kitchen/components/ticket-utils'
import { useKitchenSound } from '@/modules/kitchen/components/useKitchenSound'
import { useKitchenStore } from '@/modules/kitchen/store'
import type { KitchenTicket, KitchenTicketItem } from '@/modules/kitchen/types'

const KNOWN_STATIONS = ['kitchen', 'bar', 'grill']

export default function KitchenPage() {
  const queryClient = useQueryClient()
  const station = useKitchenStore((s) => s.station)
  const setStation = useKitchenStore((s) => s.setStation)
  const soundEnabled = useKitchenStore((s) => s.soundEnabled)
  const [now, setNow] = useState(() => Date.now())
  const [selectedId, setSelectedId] = useState<number | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const query = useQuery({
    queryKey: kitchenKeys.orders(),
    queryFn: fetchKitchenOrders,
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
    staleTime: 0,
  })

  const { refetch } = query
  useEffect(() => {
    const onFocus = () => {
      void refetch()
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refetch])

  useKitchenSound(query.data?.tickets)

  const invalidate = () => queryClient.invalidateQueries({ queryKey: kitchenKeys.all })

  const accept = useMutation({
    mutationFn: (orderId: number) => acceptKitchenOrder(orderId),
    onSuccess: () => {
      toast.success('Ticket accepted.')
      void invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const start = useMutation({
    mutationFn: (orderId: number) => startKitchenOrder(orderId),
    onSuccess: () => {
      toast.success('Preparation started.')
      void invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const ready = useMutation({
    mutationFn: (orderId: number) => readyKitchenOrder(orderId),
    onSuccess: () => {
      toast.success('Ticket marked ready.')
      void invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const completeItem = useMutation({
    mutationFn: ({ orderId, itemId }: { orderId: number; itemId: number }) =>
      completeKitchenItem(orderId, itemId),
    onSuccess: () => {
      toast.success('Item completed.')
      void invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const stations = useMemo(() => {
    const found = new Set<string>()
    query.data?.tickets.forEach((ticket) => {
      ticket.items.forEach((item) => {
        const value = item.station?.trim().toLowerCase()
        if (value) found.add(value)
      })
    })
    const known = KNOWN_STATIONS.filter((value) => found.has(value))
    const extras = [...found].filter((value) => !KNOWN_STATIONS.includes(value)).sort()
    return [...known, ...extras]
  }, [query.data])

  useEffect(() => {
    if (station === 'all') return
    if (!stations.length || !stations.includes(station)) setStation('all')
  }, [station, stations, setStation])

  const columns = useMemo(() => {
    const columns = query.data?.columns ?? { new: [], preparing: [], ready: [] }
    if (station === 'all') return columns
    return {
      new: columns.new.filter((ticket) => ticketHasStation(ticket, station)),
      preparing: columns.preparing.filter((ticket) => ticketHasStation(ticket, station)),
      ready: columns.ready.filter((ticket) => ticketHasStation(ticket, station)),
    }
  }, [query.data, station])

  const selectedTicket = useMemo(
    () => query.data?.tickets.find((ticket) => ticket.id === selectedId) ?? null,
    [query.data, selectedId],
  )

  const pendingActionFor = (ticket: KitchenTicket): KitchenTicketAction | null => {
    if (accept.isPending && accept.variables === ticket.id) return 'accept'
    if (start.isPending && start.variables === ticket.id) return 'start'
    if (ready.isPending && ready.variables === ticket.id) return 'ready'
    return null
  }

  const completingItemIds = useMemo(() => {
    const ids = new Set<number>()
    if (completeItem.isPending && completeItem.variables) ids.add(completeItem.variables.itemId)
    return ids
  }, [completeItem.isPending, completeItem.variables])

  const handleAccept = (ticket: KitchenTicket) => accept.mutate(ticket.id)
  const handleStart = (ticket: KitchenTicket) => start.mutate(ticket.id)
  const handleReady = (ticket: KitchenTicket) => ready.mutate(ticket.id)
  const handleCompleteItem = (ticket: KitchenTicket, item: KitchenTicketItem) =>
    completeItem.mutate({ orderId: ticket.id, itemId: item.id })

  const totalNew = columns.new.length
  const totalPreparing = columns.preparing.length
  const totalReady = columns.ready.length
  const totalTickets = totalNew + totalPreparing + totalReady
  const averagePrep = query.data?.averagePrepMinutes ?? null
  const lastUpdated = query.dataUpdatedAt ? new Date(query.dataUpdatedAt) : null

  const stationOptions = stations.length
    ? [{ value: 'all', label: 'All' }, ...stations.map((value) => ({ value, label: titleCase(value) }))]
    : []

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatChip label="New" value={totalNew} dot="bg-lime" tone="text-lime" />
          <StatChip label="Preparing" value={totalPreparing} dot="bg-[#F5B547]" tone="text-[#F5C96B]" />
          <StatChip label="Ready" value={totalReady} dot="bg-[#7DD3FC]" tone="text-[#A5E3FF]" />
          <div className="ml-1 flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5">
            <Timer className="h-3.5 w-3.5 text-white/40" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/40">
              Avg prep
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-white/80">
              {formatMinutesLabel(averagePrep)}
            </span>
          </div>
          <span className="hidden items-center gap-1.5 px-1 text-[10px] font-medium text-white/30 sm:inline-flex">
            {soundEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
            {soundEnabled ? 'Sound on' : 'Muted'}
          </span>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {stationOptions.length ? (
            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] p-1">
              {stationOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStation(option.value)}
                  className={cn(
                    'rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors',
                    station === option.value
                      ? 'bg-lime text-forest-950'
                      : 'text-white/55 hover:bg-white/[0.07] hover:text-white',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}

          <div className="hidden text-right sm:block">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/30">
              Last updated
            </p>
            <p className="font-mono text-[11px] tabular-nums text-white/60">
              {lastUpdated ? formatTime(lastUpdated) : '—'}
            </p>
          </div>

          <Button
            size="sm"
            onClick={() => void refetch()}
            disabled={query.isFetching}
            className="h-9 border border-white/15 bg-white/[0.06] px-3 text-white/75 hover:bg-white/10 focus-visible:ring-lime/40 focus-visible:ring-offset-forest-950"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', query.isFetching && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </div>

      {query.isError && query.data ? (
        <button
          type="button"
          onClick={() => void refetch()}
          className="flex shrink-0 items-center gap-2 border-b border-[#F5B547]/20 bg-[#F5B547]/10 px-4 py-2 text-left text-[11px] font-medium text-[#F5C96B] hover:bg-[#F5B547]/15"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Live updates paused — showing the last known tickets. Tap to retry.
        </button>
      ) : null}

      {query.isLoading ? (
        <div className="flex min-h-0 flex-1 gap-4 overflow-x-auto p-4">
          {[0, 1, 2].map((column) => (
            <div
              key={column}
              className="w-[320px] shrink-0 rounded-2xl border border-white/10 bg-white/[0.025] p-3 xl:w-auto xl:flex-1"
            >
              <Skeleton className="h-8 w-2/3 bg-white/10" />
              <div className="mt-3 space-y-3">
                {[0, 1, 2].map((card) => (
                  <div key={card} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                    <Skeleton className="h-5 w-1/2 bg-white/10" />
                    <Skeleton className="mt-3 h-3 w-2/3 bg-white/10" />
                    <Skeleton className="mt-2 h-3 w-1/2 bg-white/10" />
                    <Skeleton className="mt-4 h-9 w-full bg-white/10" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : query.isError && !query.data ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-surface p-2 shadow-pop">
            <ErrorState
              title="Kitchen display unavailable"
              description="We could not load the live ticket board. Check the connection and try again."
              onRetry={() => void refetch()}
            />
          </div>
        </div>
      ) : totalTickets === 0 && station !== 'all' ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center">
          <div>
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.06] text-white/35">
              <ChefHat className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-white/70">
              No {titleCase(station)} tickets right now
            </p>
            <p className="mt-1 text-xs text-white/40">
              Switch station or clear the filter to see the full board.
            </p>
            <button
              type="button"
              onClick={() => setStation('all')}
              className="mt-4 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/70 hover:bg-white/10"
            >
              Show all stations
            </button>
          </div>
        </div>
      ) : (
        <div className="scrollbar-thin flex min-h-0 flex-1 gap-4 overflow-x-auto p-4">
          <KitchenColumn
            title="New"
            description="Awaiting acceptance"
            accent="bg-lime"
            count={columns.new.length}
            tickets={columns.new}
            now={now}
            stationFilter={station}
            pendingActionFor={pendingActionFor}
            completingItemIds={completingItemIds}
            onOpen={(ticket) => setSelectedId(ticket.id)}
            onAccept={handleAccept}
            onStart={handleStart}
            onReady={handleReady}
            onCompleteItem={handleCompleteItem}
          />
          <KitchenColumn
            title="Preparing"
            description="On the line"
            accent="bg-[#F5B547]"
            count={columns.preparing.length}
            tickets={columns.preparing}
            now={now}
            stationFilter={station}
            pendingActionFor={pendingActionFor}
            completingItemIds={completingItemIds}
            onOpen={(ticket) => setSelectedId(ticket.id)}
            onAccept={handleAccept}
            onStart={handleStart}
            onReady={handleReady}
            onCompleteItem={handleCompleteItem}
          />
          <KitchenColumn
            title="Ready"
            description="Awaiting pickup"
            accent="bg-[#7DD3FC]"
            count={columns.ready.length}
            tickets={columns.ready}
            now={now}
            stationFilter={station}
            pendingActionFor={pendingActionFor}
            completingItemIds={completingItemIds}
            onOpen={(ticket) => setSelectedId(ticket.id)}
            onAccept={handleAccept}
            onStart={handleStart}
            onReady={handleReady}
            onCompleteItem={handleCompleteItem}
          />
        </div>
      )}

      <KitchenTicketDialog
        ticket={selectedTicket}
        now={now}
        pendingAction={selectedTicket ? pendingActionFor(selectedTicket) : null}
        completingItemIds={completingItemIds}
        onClose={() => setSelectedId(null)}
        onAccept={handleAccept}
        onStart={handleStart}
        onReady={handleReady}
        onCompleteItem={handleCompleteItem}
      />
    </div>
  )
}

function StatChip({
  label,
  value,
  dot,
  tone,
}: {
  label: string
  value: number
  dot: string
  tone: string
}) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5">
      <span className={cn('h-2 w-2 rounded-full', dot)} />
      <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/40">
        {label}
      </span>
      <span className={cn('font-mono text-sm font-semibold tabular-nums', tone)}>{value}</span>
    </div>
  )
}
