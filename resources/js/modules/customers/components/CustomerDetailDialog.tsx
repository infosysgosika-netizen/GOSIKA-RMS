import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CalendarClock, Mail, MapPin, Pencil, Phone, ReceiptText, Sparkles, StickyNote, Wallet } from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ErrorState,
  Skeleton,
  StatusBadge,
} from '@/components/ui'
import { formatCurrency, formatDateTime, formatNumber, friendlyDate, titleCase } from '@/lib/utils'
import { normalizeApiError } from '@/lib/api/client'
import { useAuthStore } from '@/stores/auth-store'
import type { Customer } from '@/types'
import { customerApi, customerKeys } from '@/modules/customers/api'
import type { CustomerDetail } from '@/modules/customers/types'

interface CustomerDetailDialogProps {
  customerId: number | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: (customer: Customer) => void
  canManage: boolean
}

export function CustomerDetailDialog({
  customerId,
  open,
  onOpenChange,
  onEdit,
  canManage,
}: CustomerDetailDialogProps) {
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const detailQuery = useQuery({
    queryKey: customerKeys.detail(customerId ?? 0),
    queryFn: () => customerApi.get(customerId as number),
    enabled: open && Boolean(customerId),
  })

  const customer = detailQuery.data
  const orders = (customer?.orders ?? customer?.recent_orders ?? [])
    .slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  const average = customer
    ? customer.average_spend ?? (customer.orders_count > 0 ? customer.total_spent / customer.orders_count : 0)
    : 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        {detailQuery.isLoading ? (
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <Skeleton className="h-16 w-16 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-3 w-56" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-20 w-full rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ) : detailQuery.isError ? (
          <ErrorState
            title="Could not load this customer"
            description={normalizeApiError(detailQuery.error).message}
            onRetry={() => detailQuery.refetch()}
          />
        ) : customer ? (
          <>
            <DialogHeader>
              <div className="flex items-start gap-4 pr-6">
                <Avatar name={customer.name} size="xl" />
                <div className="min-w-0 flex-1">
                  <DialogTitle className="truncate">{customer.name}</DialogTitle>
                  <p className="mt-1 text-xs text-muted">
                    Customer since {formatDateTime(customer.created_at)}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge variant="accent">
                      <Sparkles className="h-3 w-3" /> {formatNumber(customer.loyalty_points)} points
                    </Badge>
                    {customer.last_order_at ? (
                      <Badge variant="outline">Last visit {friendlyDate(customer.last_order_at)}</Badge>
                    ) : (
                      <Badge variant="outline">No visits yet</Badge>
                    )}
                  </div>
                </div>
              </div>
            </DialogHeader>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <ContactRow icon={<Phone />} label="Phone" value={customer.phone || 'Not provided'} />
              <ContactRow icon={<Mail />} label="Email" value={customer.email || 'Not provided'} />
              <ContactRow icon={<MapPin />} label="Address" value={customer.address || 'Not provided'} />
              <ContactRow
                icon={<CalendarClock />}
                label="Last order"
                value={customer.last_order_at ? friendlyDate(customer.last_order_at) : 'Never'}
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <StatTile label="Orders" value={formatNumber(customer.orders_count)} icon={<ReceiptText />} />
              <StatTile label="Lifetime spend" value={formatCurrency(customer.total_spent, currency)} icon={<Wallet />} />
              <StatTile label="Avg. order" value={formatCurrency(average, currency)} icon={<Wallet />} />
              <StatTile label="Loyalty" value={`${formatNumber(customer.loyalty_points)} pts`} icon={<Sparkles />} />
            </div>

            <div className="mt-4">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                <StickyNote className="h-4 w-4 text-muted" /> Notes
              </h3>
              <p className="rounded-xl border border-line bg-[#FAFBF8] px-3.5 py-3 text-[13px] leading-relaxed text-muted">
                {customer.notes || 'No notes on file.'}
              </p>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-ink">Order history</h3>
                <span className="text-[11px] text-muted">{orders.length} recent orders</span>
              </div>
              {orders.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line bg-surface px-4 py-6 text-center text-xs text-muted">
                  This customer has not placed an order yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-line">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Order</th>
                        <th>Type</th>
                        <th>Status</th>
                        <th className="text-right">Total</th>
                        <th>Placed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.slice(0, 12).map((order) => (
                        <tr key={order.id}>
                          <td>
                            <Link
                              to={`/app/orders/${order.id}`}
                              className="font-mono text-xs font-semibold text-forest hover:underline"
                            >
                              {order.order_number}
                            </Link>
                          </td>
                          <td className="text-xs text-muted">{titleCase(order.type.replace('_', ' '))}</td>
                          <td>
                            <StatusBadge status={order.status} />
                          </td>
                          <td className="text-right text-xs font-semibold tabular-nums text-ink">
                            {formatCurrency(order.total, currency)}
                          </td>
                          <td className="text-xs text-muted">{formatDateTime(order.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              {canManage ? (
                <Button onClick={() => onEdit(customer)}>
                  <Pencil className="h-4 w-4" /> Edit profile
                </Button>
              ) : null}
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function ContactRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-line bg-[#FAFBF8] px-3 py-2.5">
      <span className="mt-0.5 text-muted [&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</span>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</p>
        <p className="mt-0.5 truncate text-[13px] font-medium text-ink">{value}</p>
      </div>
    </div>
  )
}

function StatTile({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-[#FAFBF8] p-3">
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-soft text-forest [&>svg]:h-3.5 [&>svg]:w-3.5">
        {icon}
      </span>
      <p className="mt-2 truncate text-sm font-semibold tabular-nums text-ink">{value}</p>
      <p className="text-[10px] font-medium text-muted">{label}</p>
    </div>
  )
}

export type { CustomerDetail }
