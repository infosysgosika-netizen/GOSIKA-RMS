import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Clock3, Copy, QrCode, UtensilsCrossed } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui'
import { formatCurrency } from '@/lib/utils'
import type { PublicOrderResult } from '@/modules/menu/types'

interface OrderSuccessProps {
  result: PublicOrderResult
  restaurantName: string
  branchName: string
  logoUrl: string | null
  currency: string
  tableLabel: string | null
  onOrderAgain: () => void
}

export function OrderSuccess({
  result,
  restaurantName,
  branchName,
  logoUrl,
  currency,
  tableLabel,
  onOrderAgain,
}: OrderSuccessProps) {
  const [qrFailed, setQrFailed] = useState(false)
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const trackingPath = result.trackingToken ? `/track/${result.trackingToken}` : null
  const trackingUrl = trackingPath ? `${origin}${trackingPath}` : null

  const copyLink = async () => {
    if (!trackingUrl) return
    try {
      await navigator.clipboard.writeText(trackingUrl)
      toast.success('Tracking link copied.')
    } catch {
      toast.error('Could not copy the link. Select it manually instead.')
    }
  }

  return (
    <div className="relative pb-10">
      <div className="relative overflow-hidden bg-forest-950 px-5 pb-10 pt-9 text-center text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(ellipse at 15% 0%, #5EFF00 0%, transparent 45%), radial-gradient(ellipse at 90% 100%, #E87532 0%, transparent 45%)',
          }}
        />
        <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-lime text-forest-950 shadow-[0_0_0_8px_rgba(94,255,0,0.12)]">
          <CheckCircle2 className="h-7 w-7" strokeWidth={2.2} />
        </div>
        <p className="relative mt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-lime">
          Order placed
        </p>
        <h1 className="relative mt-1 font-serif text-2xl font-semibold tracking-[-0.02em]">
          Thank you{result.orderNumber ? '' : ''}
        </h1>
        <p className="relative mt-1.5 text-[12px] text-white/55">
          {restaurantName} · {branchName}
          {tableLabel ? ` · Table ${tableLabel}` : ''}
        </p>
      </div>

      <div className="-mt-5 px-4">
        <div className="rounded-2xl border border-[#E8E0D2] bg-[#FFFCF6] p-4 shadow-card">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#F0E9DB]">
              {logoUrl ? (
                <img src={logoUrl} alt={restaurantName} className="h-full w-full object-cover" />
              ) : (
                <UtensilsCrossed className="h-5 w-5 text-[#A1988B]" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A1988B]">
                Order number
              </p>
              <p className="truncate text-lg font-bold tracking-[-0.01em] text-[#24352C]">
                {result.orderNumber}
              </p>
            </div>
            {result.total !== null ? (
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A1988B]">
                  Total
                </p>
                <p className="font-mono text-sm font-semibold tabular-nums text-[#24352C]">
                  {formatCurrency(result.total, currency)}
                </p>
              </div>
            ) : null}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#F5F1E7] px-3 py-2.5">
              <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-[#A1988B]">
                Status
              </p>
              <p className="mt-0.5 text-[12px] font-semibold capitalize text-[#24352C]">
                {result.status.replace(/_/g, ' ')}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F1E7] px-3 py-2.5">
              <p className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#A1988B]">
                <Clock3 className="h-2.5 w-2.5" /> Estimate
              </p>
              <p className="mt-0.5 text-[12px] font-semibold text-[#24352C]">
                {result.estimatedReadyAt
                  ? new Date(result.estimatedReadyAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Confirmed shortly'}
              </p>
            </div>
          </div>

          {trackingPath && trackingUrl ? (
            <div className="mt-4 rounded-xl border border-[#E8E0D2] bg-white p-3">
              <div className="flex items-center gap-3">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-[#F7F2E7]">
                  {qrFailed ? (
                    <QrCode className="h-8 w-8 text-[#B0A797]" />
                  ) : (
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=6&data=${encodeURIComponent(trackingUrl)}`}
                      alt={`QR code to track order ${result.orderNumber}`}
                      className="h-20 w-20"
                      onError={() => setQrFailed(true)}
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-[#24352C]">Track your order</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-[#8A8378]">
                    Scan the code or open the link to follow live status updates.
                  </p>
                  <button
                    type="button"
                    onClick={() => void copyLink()}
                    className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-forest hover:underline"
                  >
                    <Copy className="h-3 w-3" /> Copy tracking link
                  </button>
                </div>
              </div>
              <Link
                to={trackingPath}
                className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-forest text-[12px] font-semibold text-white hover:bg-forest-800"
              >
                View live status <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-[#E8E0D2] bg-[#F7F2E7] px-3 py-3 text-[11px] leading-relaxed text-[#6B746E]">
              Please keep your order number <strong>{result.orderNumber}</strong> — the restaurant
              will confirm your order shortly.
            </div>
          )}

          <Button
            onClick={onOrderAgain}
            className="mt-4 h-11 w-full rounded-xl border border-[#E0D6C4] bg-white text-[13px] font-semibold text-forest shadow-none hover:bg-[#F7F2E7]"
          >
            Order again
          </Button>
        </div>
      </div>

      <p className="mt-6 text-center text-[10px] text-[#A1988B]">
        No account needed · This link is unique to your order
      </p>
    </div>
  )
}
