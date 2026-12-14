import { Printer, ReceiptText } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ErrorState,
  Skeleton,
  StatusBadge,
} from '@/components/ui'
import { ReceiptBody } from '@/modules/pos/components/ReceiptDialog'
import type { OrderDetail } from '@/modules/orders/types'
import { formatDateTime, titleCase } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

interface OrderReceiptDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: OrderDetail | null
  loading?: boolean
  error?: unknown
  onRetry?: () => void
  currency: string
}

export function OrderReceiptDialog({
  open,
  onOpenChange,
  order,
  loading = false,
  error,
  onRetry,
  currency,
}: OrderReceiptDialogProps) {
  const user = useAuthStore((state) => state.user)
  const cashierName = user?.name ?? 'Cashier'
  const payments = order?.payments ?? []
  const receipt = order
    ? {
        restaurant: user?.tenant?.name ?? 'Restaurant',
        logo_url: user?.tenant?.logo_url ?? null,
        show_logo: true,
        receipt_header: user?.tenant?.name ?? 'Restaurant',
        receipt_footer: 'Thank you for dining with us.',
        branch_name: order.branch?.name,
        cashier_name: cashierName,
        issued_at: order.updated_at,
      }
    : undefined

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="flex max-h-[92dvh] flex-col overflow-hidden p-4 sm:p-6">
        <DialogHeader className="mb-3 shrink-0 sm:mb-4">
          <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-soft text-forest sm:h-11 sm:w-11">
            <ReceiptText className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <DialogTitle>Order receipt</DialogTitle>
          <DialogDescription>
            {order ? `Review or print the receipt for ${order.order_number}.` : 'Receipt details.'}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : error ? (
          <ErrorState
            title="Could not load receipt"
            description="The order receipt could not be loaded."
            onRetry={onRetry}
          />
        ) : order ? (
          <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-line bg-[#FAFBF8] p-3 sm:p-4">
            <div className="mb-2 flex shrink-0 flex-wrap items-center gap-2">
              <StatusBadge status={order.payment_status} />
              <span className="text-[11px] text-muted">{formatDateTime(order.updated_at)}</span>
              <span className="ml-auto text-[11px] text-muted">
                {titleCase(order.status)}
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto rounded-lg bg-surface px-3 py-3 scrollbar-thin sm:px-4 sm:py-4">
              <ReceiptBody
                order={order}
                receipt={receipt}
                payments={payments}
                currency={currency}
                cashierName={cashierName}
              />
            </div>
          </div>
        ) : null}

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
        </DialogFooter>

        {order ? (
          <>
            <style>{`
              @media print {
                body * { visibility: hidden !important; }
                #order-receipt-print, #order-receipt-print * { visibility: visible !important; }
                #order-receipt-print {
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
            <div id="order-receipt-print" className="print-area hidden">
              <ReceiptBody
                order={order}
                receipt={receipt}
                payments={payments}
                currency={currency}
                cashierName={cashierName}
              />
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
