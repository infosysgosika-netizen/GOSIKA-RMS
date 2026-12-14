import {
  CheckCircle2,
  Clock3,
  MapPin,
  Printer,
  QrCode,
  ReceiptText,
  UserRound,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { formatCurrency, formatDateTime, titleCase } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import type { CheckoutResponse, PosReceipt } from '@/modules/pos/types'
import { posPaymentMethodLabel } from '@/modules/pos/types'
import type { Order, Payment } from '@/types'

interface ReceiptDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: CheckoutResponse | null
  currency: string
  canCreate: boolean
  onNewOrder: () => void
  showNewOrder?: boolean
}

export function ReceiptBody({
  order,
  receipt,
  payments,
  currency,
  cashierName,
}: {
  order: Order
  receipt?: PosReceipt
  payments: Payment[]
  currency: string
  cashierName: string
}) {
  const orderNumber = receipt?.order_number ?? order.order_number
  const branchName = receipt?.branch_name ?? order.branch?.name ?? 'Restaurant'
  const issuedAt = receipt?.issued_at ?? order.updated_at ?? order.created_at
  const restaurantName = receipt?.restaurant ?? branchName
  const trackingUrl =
    receipt?.tracking_url ||
    (receipt?.tracking_token ? `${window.location.origin}/track/${receipt.tracking_token}` : '')
  const [trackingQrUrl, setTrackingQrUrl] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setTrackingQrUrl(null)

    if (!trackingUrl) return () => {
      active = false
    }

    QRCode.toDataURL(trackingUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 192,
    })
      .then((dataUrl) => {
        if (active) setTrackingQrUrl(dataUrl)
      })
      .catch(() => {
        if (active) setTrackingQrUrl(null)
      })

    return () => {
      active = false
    }
  }, [trackingUrl])

  const items =
    order.items && order.items.length
      ? order.items.map((item) => ({
          key: `item-${item.id}`,
          name: item.product_name,
          quantity: item.quantity,
          total: Number(item.total),
          variant: item.variant_name,
          modifiers: item.modifiers?.map((modifier) => modifier.name) ?? [],
        }))
      : (receipt?.items ?? []).map((item, index) => ({
          key: `receipt-${index}`,
          name: item.name,
          quantity: item.quantity,
          total: Number(item.total),
          variant: null,
          modifiers: item.modifiers ?? [],
        }))

  const change =
    payments.length === 1 && Number(paymentField(payments[0], 'tendered')) > 0
      ? Number(paymentField(payments[0], 'tendered')) - Number(payments[0].amount)
      : 0

  return (
    <div className="mx-auto max-w-[360px] font-mono text-[11px] leading-relaxed text-ink">
      <div className="text-center">
        {receipt?.show_logo !== false && receipt?.logo_url ? (
          <img
            src={receipt.logo_url}
            alt={`${restaurantName} logo`}
            className="mx-auto h-12 w-12 rounded object-contain"
          />
        ) : null}
        <p className="mt-1 text-[13px] font-bold">
          {receipt?.receipt_header || restaurantName}
        </p>
        <p className="mt-2 flex items-center justify-center gap-1 text-[11px] font-semibold">
          <MapPin className="h-3 w-3" /> {branchName}
        </p>
      </div>

      <div className="my-3 border-t border-dashed border-line" />

      <div className="space-y-1">
        <div className="flex justify-between gap-3">
          <span className="text-muted">Receipt</span>
          <span className="font-semibold">{orderNumber}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted">Date</span>
          <span>{formatDateTime(issuedAt)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted">Cashier</span>
          <span>{receipt?.cashier_name ?? cashierName}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted">Type</span>
          <span>
            {titleCase(order.type)}
            {order.table ? ` · ${order.table.name || `Table ${order.table.number}`}` : ''}
          </span>
        </div>
        {order.customer?.name ? (
          <div className="flex justify-between gap-3">
            <span className="text-muted">Customer</span>
            <span>{order.customer.name}</span>
          </div>
        ) : null}
      </div>

      <div className="my-3 border-t border-dashed border-line" />

      <div className="space-y-2">
        {items.length ? (
          items.map((item) => (
            <div key={item.key}>
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0">
                  {item.quantity} × {item.name}
                </span>
                <span className="shrink-0 tabular-nums">{formatCurrency(item.total, currency)}</span>
              </div>
              {item.variant ? <p className="pl-3 text-[10px] text-muted">{item.variant}</p> : null}
              {item.modifiers.length ? (
                <p className="pl-3 text-[10px] text-muted">{item.modifiers.join(', ')}</p>
              ) : null}
            </div>
          ))
        ) : (
          <p className="text-muted">No item detail returned for this receipt.</p>
        )}
      </div>

      <div className="my-3 border-t border-dashed border-line" />

      <div className="space-y-1">
        <div className="flex justify-between gap-3">
          <span className="text-muted">Subtotal</span>
          <span className="tabular-nums">{formatCurrency(order.subtotal, currency)}</span>
        </div>
        {Number(order.discount_amount) > 0 ? (
          <div className="flex justify-between gap-3">
            <span className="text-muted">Discount</span>
            <span className="tabular-nums">−{formatCurrency(order.discount_amount, currency)}</span>
          </div>
        ) : null}
        <div className="flex justify-between gap-3">
          <span className="text-muted">Tax</span>
          <span className="tabular-nums">{formatCurrency(order.tax_amount, currency)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted">Service charge</span>
          <span className="tabular-nums">{formatCurrency(order.service_charge, currency)}</span>
        </div>
        <div className="mt-1 flex justify-between gap-3 border-t border-line pt-1.5 text-[13px] font-bold">
          <span>Total</span>
          <span className="tabular-nums">{formatCurrency(order.total, currency)}</span>
        </div>
        {Number(order.paid_amount) > 0 && Number(order.paid_amount) !== Number(order.total) ? (
          <div className="flex justify-between gap-3">
            <span className="text-muted">Paid</span>
            <span className="tabular-nums">{formatCurrency(order.paid_amount, currency)}</span>
          </div>
        ) : null}
      </div>

      {payments.length ? (
        <>
          <div className="my-3 border-t border-dashed border-line" />
          <div className="space-y-1">
            {payments.map((payment) => (
              <div key={payment.id} className="flex justify-between gap-3">
                <span className="text-muted">{posPaymentMethodLabel(payment.method)}</span>
                <span className="tabular-nums">{formatCurrency(payment.amount, currency)}</span>
              </div>
            ))}
            {change > 0 ? (
              <div className="flex justify-between gap-3 font-semibold">
                <span>Change</span>
                <span className="tabular-nums">{formatCurrency(change, currency)}</span>
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      {trackingUrl || receipt?.qr_url ? (
        <>
          <div className="my-3 border-t border-dashed border-line" />
          <div className="flex flex-col items-center gap-1.5 text-center">
            {trackingQrUrl || receipt?.qr_url ? (
              <img
                src={trackingQrUrl || receipt?.qr_url || ''}
                alt="Order tracking QR code"
                className="h-24 w-24 rounded bg-white object-contain p-1"
              />
            ) : (
              <QrCode className="h-10 w-10 text-forest" />
            )}
            {receipt?.tracking_token ? (
              <p className="text-[10px] text-muted">Track: {receipt.tracking_token}</p>
            ) : null}
            {receipt?.tracking_url ? (
              <p className="break-all text-[10px] text-muted">{receipt.tracking_url}</p>
            ) : null}
          </div>
        </>
      ) : null}

      {order.notes ? (
        <>
          <div className="my-3 border-t border-dashed border-line" />
          <p className="text-[10px] text-muted">{order.notes}</p>
        </>
      ) : null}

      <div className="my-3 border-t border-dashed border-line" />
      <p className="text-center text-[10px] font-semibold uppercase tracking-[0.16em]">
        {receipt?.receipt_footer || 'Thank you · Please visit again'}
      </p>
    </div>
  )
}

/** Payment resources may echo cash-tendered metadata. */
function paymentField(payment: Payment, field: string): unknown {
  return (payment as Payment & Record<string, unknown>)[field]
}

export function ReceiptDialog({
  open,
  onOpenChange,
  data,
  currency,
  canCreate,
  onNewOrder,
  showNewOrder = true,
}: ReceiptDialogProps) {
  const user = useAuthStore((state) => state.user)
  const payments = data
    ? data.payments ?? (data.payment ? [data.payment] : [])
    : []
  const order = data?.order

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="flex max-h-[92dvh] flex-col overflow-hidden p-4 sm:p-6">
        <DialogHeader className="mb-3 shrink-0 sm:mb-4">
          <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-[#E7F5EC] text-[#177245] sm:h-11 sm:w-11">
            <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <DialogTitle>Payment successful</DialogTitle>
          <DialogDescription>
            {order
              ? `${order.order_number} is settled. Print the receipt or start the next order.`
              : 'The receipt is ready.'}
          </DialogDescription>
        </DialogHeader>

        {order ? (
          <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-line bg-[#FAFBF8] p-3 sm:p-4">
            <div className="mb-2 flex shrink-0 flex-wrap items-center gap-2">
              <Badge variant="success" dot>
                Paid
              </Badge>
              <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                <Clock3 className="h-3 w-3" /> {formatDateTime(order.updated_at)}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                <UserRound className="h-3 w-3" /> {user?.name ?? 'Cashier'}
              </span>
              <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted">
                <ReceiptText className="h-3 w-3" /> {order.order_number}
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto rounded-lg bg-surface px-3 py-3 scrollbar-thin sm:px-4 sm:py-4">
              <ReceiptBody
                order={order}
                receipt={data?.receipt}
                payments={payments}
                currency={currency}
                cashierName={user?.name ?? 'Cashier'}
              />
            </div>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-muted">No receipt data available.</p>
        )}

        <DialogFooter className="mt-4 shrink-0">
          <Button
            type="button"
            variant="secondary"
            onClick={() => window.print()}
            disabled={!order}
            className="min-h-[44px]"
          >
            <Printer className="h-4 w-4" /> Print receipt
          </Button>
          {showNewOrder ? (
            <Button
              type="button"
              variant="accent"
              onClick={onNewOrder}
              disabled={!canCreate}
              className="min-h-[44px]"
            >
              <ReceiptText className="h-4 w-4" /> New order
            </Button>
          ) : null}
        </DialogFooter>

        {order ? (
          <>
            <style>{`
              @media print {
                body * { visibility: hidden !important; }
                #pos-receipt-print, #pos-receipt-print * { visibility: visible !important; }
                #pos-receipt-print {
                  position: absolute !important;
                  left: 0 !important;
                  top: 0 !important;
                  width: 100% !important;
                  padding: 12mm !important;
                  background: #fff !important;
                  display: block !important;
                }
              }
            `}</style>
            <div id="pos-receipt-print" className="print-area hidden">
              <ReceiptBody
                order={order}
                receipt={data?.receipt}
                payments={payments}
                currency={currency}
                cashierName={user?.name ?? 'Cashier'}
              />
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
