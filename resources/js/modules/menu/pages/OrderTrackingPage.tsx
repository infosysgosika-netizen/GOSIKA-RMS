import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Clock3, Phone, RefreshCw, UtensilsCrossed } from 'lucide-react'
import { Button, ErrorState, Skeleton } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency } from '@/lib/utils'
import { fetchOrderTracking, publicMenuKeys } from '../api'
import { isTerminalStatus, StatusStepper, trackingStatusLabel } from '../components/StatusStepper'

export default function OrderTrackingPage() {
  const { trackingToken = '' } = useParams<{ trackingToken: string }>()

  const query = useQuery({
    queryKey: publicMenuKeys.tracking(trackingToken),
    queryFn: () => fetchOrderTracking(trackingToken),
    enabled: Boolean(trackingToken),
    refetchInterval: (q) => {
      const status = q.state.data?.status
      return status && isTerminalStatus(status) ? false : 8_000
    },
  })

  if (query.isLoading) {
    return (
      <div className="mx-auto min-h-screen max-w-lg bg-[#FFFCF6] p-4 space-y-4">
        <Skeleton className="h-36 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    )
  }

  if (query.isError || !query.data) {
    return (
      <div className="mx-auto min-h-screen max-w-lg bg-[#FFFCF6] p-6">
        <ErrorState
          title="Order not found"
          description={normalizeApiError(query.error).message}
          onRetry={() => query.refetch()}
        />
      </div>
    )
  }

  const order = query.data
  const menuPath =
    order.restaurant.slug && order.branch.slug
      ? `/menu/${order.restaurant.slug}/${order.branch.slug}`
      : null

  return (
    <div className="mx-auto min-h-screen max-w-lg bg-[#FFFCF6] pb-12">
      <header className="relative overflow-hidden bg-forest-950 px-5 pb-9 pt-6 text-white">
        <div className="flex items-center justify-between gap-3">
          {menuPath ? (
            <Link
              to={menuPath}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to menu
            </Link>
          ) : (
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-lime">
              Live order status
            </span>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/10"
            onClick={() => query.refetch()}
            loading={query.isFetching}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>

        <div className="mt-5 flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/10">
            {order.restaurant.logo_url ? (
              <img src={order.restaurant.logo_url} alt={order.restaurant.name} className="h-full w-full object-cover" />
            ) : (
              <UtensilsCrossed className="h-5 w-5 text-lime" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-lime">
              {trackingStatusLabel(order.status)}
            </p>
            <h1 className="truncate font-mono text-xl font-bold text-white">{order.orderNumber}</h1>
            <p className="text-xs text-white/65">
              {order.restaurant.name} · {order.branch.name}
            </p>
          </div>
        </div>
      </header>

      <div className="-mt-5 space-y-4 px-4">
        <div className="rounded-2xl border border-[#E8E0D2] bg-white p-5 shadow-card">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#24352C]">Order progress</h2>
            {order.estimatedReadyAt && !isTerminalStatus(order.status) ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F1E7] px-2.5 py-1 text-[11px] font-medium text-[#6B746E]">
                <Clock3 className="h-3 w-3" />
                Est.{' '}
                {new Date(order.estimatedReadyAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            ) : null}
          </div>

          <StatusStepper
            status={order.status}
            placedAt={order.placedAt}
            confirmedAt={order.confirmedAt}
            preparingAt={order.preparingAt}
            readyAt={order.readyAt}
            completedAt={order.completedAt}
            cancelledAt={order.cancelledAt}
          />

          {order.cancellationReason ? (
            <div className="mt-4 rounded-xl border border-[#EFC9C4] bg-[#FBEAE8] px-3.5 py-2.5 text-xs text-[#B03A2E]">
              Reason: {order.cancellationReason}
            </div>
          ) : null}
        </div>

        <div className="rounded-2xl border border-[#E8E0D2] bg-white p-5 shadow-card">
          <h2 className="text-sm font-semibold text-[#24352C]">Order summary</h2>
          <ul className="mt-3 divide-y divide-[#F0E9DB]">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-start gap-3 py-2.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#EDE6D9] text-[#9A8C74]">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.productName}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <UtensilsCrossed className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#24352C]">
                    <span className="mr-1.5 font-mono text-xs font-semibold text-forest">
                      {item.quantity}×
                    </span>
                    {item.productName}
                    {item.variantName ? (
                      <span className="ml-1 text-xs text-[#8A8378]">({item.variantName})</span>
                    ) : null}
                  </p>
                  {item.modifiers.length > 0 ? (
                    <p className="mt-0.5 text-xs text-[#8A8378]">
                      {item.modifiers.map((m) => m.name).join(' · ')}
                    </p>
                  ) : null}
                  {item.notes ? (
                    <p className="mt-0.5 text-xs italic text-[#9A5B16]">{item.notes}</p>
                  ) : null}
                </div>
                <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#24352C]">
                  {formatCurrency(item.total, order.currency)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3 space-y-1.5 border-t border-[#EDE6D8] pt-3 text-xs text-[#6B746E]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(order.subtotal, order.currency)}</span>
            </div>
            {order.discountAmount > 0 ? (
              <div className="flex justify-between text-[#177245]">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-{formatCurrency(order.discountAmount, order.currency)}</span>
              </div>
            ) : null}
            {order.taxAmount > 0 ? (
              <div className="flex justify-between">
                <span>Tax</span>
                <span className="font-mono tabular-nums">{formatCurrency(order.taxAmount, order.currency)}</span>
              </div>
            ) : null}
            {order.serviceCharge > 0 ? (
              <div className="flex justify-between">
                <span>Service charge</span>
                <span className="font-mono tabular-nums">{formatCurrency(order.serviceCharge, order.currency)}</span>
              </div>
            ) : null}
            <div className="flex justify-between pt-1.5 text-sm font-bold text-[#24352C]">
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatCurrency(order.total, order.currency)}</span>
            </div>
          </div>
        </div>

        {order.branch.phone ? (
          <div className="flex items-center justify-between rounded-2xl border border-[#E8E0D2] bg-white px-4 py-3 text-xs text-[#6B746E]">
            <span>Questions about your order?</span>
            <a
              href={`tel:${order.branch.phone}`}
              className="inline-flex items-center gap-1.5 font-semibold text-forest hover:underline"
            >
              <Phone className="h-3.5 w-3.5" /> {order.branch.phone}
            </a>
          </div>
        ) : null}
      </div>
    </div>
  )
}
