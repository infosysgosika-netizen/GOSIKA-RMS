import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Ban,
  ChevronDown,
  CreditCard,
  MapPin,
  Printer,
  ReceiptText,
  SplitSquareHorizontal,
  User,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { PERMISSIONS } from '@/lib/permissions'
import { cn, formatCurrency, formatDateTime, formatNumber, titleCase } from '@/lib/utils'
import { normalizeApiError } from '@/lib/api/client'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  ErrorState,
  PageHeader,
  Skeleton,
  StatusBadge,
} from '@/components/ui'
import type { OrderStatus } from '@/types'
import { orderApi, orderKeys } from '@/modules/orders/api'
import type { OrderDetail, SplitOrderItemPayload } from '@/modules/orders/types'
import { ORDER_NEXT_STATUS, ORDER_TYPE_LABELS } from '@/modules/orders/types'
import { CancelOrderDialog } from '@/modules/orders/components/CancelOrderDialog'
import { TransferTableDialog } from '@/modules/orders/components/TransferTableDialog'
import { SplitBillDialog } from '@/modules/orders/components/SplitBillDialog'
import { OrderStatusTimeline } from '@/modules/orders/components/OrderStatusTimeline'
import { OrderSummaryPanel } from '@/modules/orders/components/OrderSummaryPanel'
import { ProductThumb } from '@/modules/products/components/ProductThumb'

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const orderId = Number(id)
  const queryClient = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const restaurantName = useAuthStore((s) => s.user?.tenant?.name ?? 'Restaurant')
  const branchName = useAuthStore(
    (s) =>
      s.user?.branches.find((branch) => branch.id === s.activeBranchId)?.name ??
      s.user?.branches?.[0]?.name ??
      '',
  )
  const canUpdate = useAuthStore((s) => s.hasPermission(PERMISSIONS.ORDER_UPDATE))
  const canCancel = useAuthStore((s) => s.hasPermission(PERMISSIONS.ORDER_CANCEL))

  const [transferOpen, setTransferOpen] = useState(false)
  const [splitOpen, setSplitOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)

  const orderQuery = useQuery({
    queryKey: orderKeys.detail(orderId),
    queryFn: () => orderApi.get(orderId),
    enabled: Number.isFinite(orderId) && orderId > 0,
  })

  const order = orderQuery.data

  const statusMutation = useMutation({
    mutationFn: (next: OrderStatus) => orderApi.changeStatus(orderId, { status: next }),
    onSuccess: (_data, next) => {
      toast.success(`Order moved to ${titleCase(next)}`)
      queryClient.invalidateQueries({ queryKey: orderKeys.all })
      queryClient.invalidateQueries({ queryKey: ['tables'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const transferMutation = useMutation({
    mutationFn: (tableId: number) => orderApi.transfer(orderId, { table_id: tableId }),
    onSuccess: () => {
      toast.success('Order transferred to the new table')
      setTransferOpen(false)
      queryClient.invalidateQueries({ queryKey: orderKeys.all })
      queryClient.invalidateQueries({ queryKey: ['tables'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const splitMutation = useMutation({
    mutationFn: (items: SplitOrderItemPayload[]) => orderApi.split(orderId, { items }),
    onSuccess: () => {
      toast.success('Split bill created')
      setSplitOpen(false)
      queryClient.invalidateQueries({ queryKey: orderKeys.all })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const cancelMutation = useMutation({
    mutationFn: (reason: string) => orderApi.cancel(orderId, reason),
    onSuccess: () => {
      toast.success('Order cancelled')
      setCancelOpen(false)
      queryClient.invalidateQueries({ queryKey: orderKeys.all })
      queryClient.invalidateQueries({ queryKey: ['tables'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  if (orderQuery.isLoading) {
    return (
      <div className="page-container">
        <Skeleton className="h-4 w-32" />
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-7 w-52" />
            <Skeleton className="h-3 w-72" />
          </div>
          <Skeleton className="h-10 w-72" />
        </div>
        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-5">
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      </div>
    )
  }

  if (orderQuery.isError || !order) {
    return (
      <div className="page-container">
        <Link
          to="/app/orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to orders
        </Link>
        <Card className="mt-4">
          <ErrorState
            title="Order not available"
            description={normalizeApiError(orderQuery.error).message}
            onRetry={() => orderQuery.refetch()}
          />
        </Card>
      </div>
    )
  }

  const nextStatuses = ORDER_NEXT_STATUS[order.status] ?? []
  const isActive = order.status !== 'completed' && order.status !== 'cancelled'
  const balance = Number(order.total) - Number(order.paid_amount)

  return (
    <div className="page-container">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .print-area, .print-area * { visibility: visible !important; }
          .print-area { display: block !important; position: absolute; left: 0; top: 0; width: 100%; padding: 0; }
          .no-print { display: none !important; }
          @page { margin: 12mm; }
        }
      `}</style>

      <div className="no-print">
        <Link
          to="/app/orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to orders
        </Link>

        <PageHeader
          className="mt-3"
          eyebrow="Order detail"
          title={order.order_number}
          description={`${ORDER_TYPE_LABELS[order.type] ?? titleCase(order.type)}${
            order.table ? ` · Table ${order.table.number}` : ''
          } · Placed ${formatDateTime(order.created_at)}${order.waiter?.name ? ` by ${order.waiter.name}` : ''}`}
          actions={
            <>
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print receipt
              </Button>
              {canUpdate && isActive ? (
                <>
                  <Button variant="secondary" onClick={() => setTransferOpen(true)}>
                    <ArrowRightLeft className="h-4 w-4" /> Transfer
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setSplitOpen(true)}
                    disabled={(order.items?.length ?? 0) < 2}
                    title={(order.items?.length ?? 0) < 2 ? 'Needs at least two items to split' : undefined}
                  >
                    <SplitSquareHorizontal className="h-4 w-4" /> Split bill
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button disabled={nextStatuses.length === 0 || statusMutation.isPending}>
                        Update status <ChevronDown className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuLabel>Move order to</DropdownMenuLabel>
                      {nextStatuses.map((next) => (
                        <DropdownMenuItem key={next} onSelect={() => statusMutation.mutate(next)}>
                          <ArrowRight className="h-4 w-4 text-muted" /> {titleCase(next)}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              ) : null}
              {canCancel && isActive ? (
                <Button variant="danger-soft" onClick={() => setCancelOpen(true)}>
                  <Ban className="h-4 w-4" /> Cancel
                </Button>
              ) : null}
            </>
          }
        >
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusBadge status={order.status} />
            <StatusBadge status={order.payment_status} label={`${titleCase(order.payment_status)} payment`} />
            <Badge variant="outline">
              {ORDER_TYPE_LABELS[order.type] ?? titleCase(order.type)}
            </Badge>
            {order.table ? (
              <Badge variant="forest">
                <MapPin className="h-3 w-3" /> Table {order.table.number}
              </Badge>
            ) : null}
            {order.waiter?.name ? (
              <Badge variant="outline">
                <User className="h-3 w-3" /> {order.waiter.name}
              </Badge>
            ) : null}
          </div>
        </PageHeader>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Service details</CardTitle>
                <span className="text-[11px] text-muted">Last updated {formatDateTime(order.updated_at)}</span>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <MetaTile label="Order number" value={<span className="font-mono">{order.order_number}</span>} />
                <MetaTile
                  label="Customer"
                  value={order.customer?.name || 'Walk-in guest'}
                  hint={order.customer?.phone ?? undefined}
                />
                <MetaTile
                  label="Table"
                  value={order.table ? `${order.table.number}${order.table.name ? ` · ${order.table.name}` : ''}` : 'No table'}
                />
                <MetaTile label="Waiter" value={order.waiter?.name || 'Unassigned'} />
                <MetaTile label="Branch" value={order.branch?.name || branchName || 'Current branch'} />
                <MetaTile label="Items" value={`${formatNumber(order.items_count ?? order.items?.length ?? 0)} items`} />
                {order.notes ? (
                  <div className="rounded-xl border border-line bg-[#FAFBF8] px-3.5 py-3 sm:col-span-2 lg:col-span-3">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">Order notes</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink">{order.notes}</p>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Items</CardTitle>
                <Badge variant="outline">{order.items?.length ?? 0} lines</Badge>
              </CardHeader>
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th className="text-center">Qty</th>
                      <th className="text-right">Unit price</th>
                      <th className="text-right">Tax</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(order.items ?? []).map((item) => (
                      <tr key={item.id}>
                        <td className="min-w-[240px]">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <ProductThumb name={item.product_name} src={item.image_url} size="sm" />
                                <p className="font-medium text-ink">{item.product_name}</p>
                              </div>
                              {item.variant_name ? (
                                <p className="text-[11px] text-muted">{item.variant_name}</p>
                              ) : null}
                              {item.modifiers?.length ? (
                                <ul className="mt-1 space-y-0.5">
                                  {item.modifiers.map((modifier) => (
                                    <li key={modifier.id} className="text-[11px] text-muted">
                                      + {modifier.name}
                                      {Number(modifier.price) > 0
                                        ? ` · ${formatCurrency(modifier.price, currency)}`
                                        : ''}
                                    </li>
                                  ))}
                                </ul>
                              ) : null}
                              {item.notes ? (
                                <p className="mt-1 text-[11px] italic text-muted">“{item.notes}”</p>
                              ) : null}
                            </div>
                            <StatusBadge status={item.status} />
                          </div>
                        </td>
                        <td className="text-center font-medium tabular-nums">{item.quantity}</td>
                        <td className="text-right tabular-nums text-muted">
                          {formatCurrency(item.unit_price, currency)}
                        </td>
                        <td className="text-right tabular-nums text-muted">
                          {formatCurrency(item.tax_amount, currency)}
                        </td>
                        <td className="text-right font-semibold tabular-nums text-ink">
                          {formatCurrency(item.total, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-[#FAFBF8] px-4 py-3 text-xs text-muted">
                <span>
                  {formatNumber(order.items?.reduce((sum, item) => sum + Number(item.quantity), 0) ?? 0)} units ·{' '}
                  {order.items?.length ?? 0} lines
                </span>
                <span className="font-semibold text-ink">
                  Items total {formatCurrency(order.subtotal, currency)}
                </span>
              </div>
            </Card>

            <OrderStatusTimeline
              history={order.status_history}
              currentStatus={order.status}
              createdAt={order.created_at}
            />

            {order.payments && order.payments.length > 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-muted" /> Payments
                  </CardTitle>
                  <Badge variant="outline">{order.payments.length} recorded</Badge>
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Reference</th>
                        <th>Method</th>
                        <th>Status</th>
                        <th className="text-right">Amount</th>
                        <th>Paid at</th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.payments.map((payment) => (
                        <tr key={payment.id}>
                          <td className="font-mono text-xs text-ink">{payment.reference}</td>
                          <td className="text-xs text-muted">{titleCase(payment.method.replace('_', ' '))}</td>
                          <td>
                            <StatusBadge status={payment.status} />
                          </td>
                          <td className="text-right text-xs font-semibold tabular-nums text-ink">
                            {formatCurrency(payment.amount, currency)}
                          </td>
                          <td className="text-xs text-muted">{formatDateTime(payment.paid_at ?? payment.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            ) : null}
          </div>

          <div className="space-y-5 lg:sticky lg:top-[calc(var(--topbar-height)+1.25rem)] lg:self-start">
            <OrderSummaryPanel order={order} currency={currency} />

            <Card>
              <CardHeader>
                <CardTitle>Payment state</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-muted">Status</span>
                  <StatusBadge status={order.payment_status} />
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-muted">Paid</span>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatCurrency(order.paid_amount, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-muted">Balance due</span>
                  <span className={cn('font-semibold tabular-nums', balance > 0 ? 'text-danger' : 'text-ink')}>
                    {formatCurrency(Math.max(0, balance), currency)}
                  </span>
                </div>
                <p className="rounded-lg border border-line bg-[#FAFBF8] px-3 py-2 text-[11px] leading-relaxed text-muted">
                  Record or refund payments from the Payments module. This page reflects the latest server
                  totals.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <div className="print-area hidden">
        <Receipt order={order} currency={currency} restaurantName={restaurantName} branchName={branchName} />
      </div>

      <TransferTableDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        currentTableId={order.table?.id}
        loading={transferMutation.isPending}
        onConfirm={(tableId) => transferMutation.mutate(tableId)}
      />

      <SplitBillDialog
        open={splitOpen}
        onOpenChange={setSplitOpen}
        order={order}
        loading={splitMutation.isPending}
        onConfirm={(items) => splitMutation.mutate(items)}
      />

      <CancelOrderDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        orderNumber={order.order_number}
        loading={cancelMutation.isPending}
        onConfirm={(reason) => cancelMutation.mutate(reason)}
      />
    </div>
  )
}

function MetaTile({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-[#FAFBF8] px-3.5 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</p>
      <p className="mt-1 truncate text-[13px] font-medium text-ink">{value}</p>
      {hint ? <p className="mt-0.5 truncate text-[11px] text-muted">{hint}</p> : null}
    </div>
  )
}

function Receipt({
  order,
  currency,
  restaurantName,
  branchName,
}: {
  order: OrderDetail
  currency: string
  restaurantName: string
  branchName: string
}) {
  return (
    <div className="mx-auto max-w-[380px] text-[12px] text-ink">
      <div className="mb-4 border-b border-dashed border-line pb-3 text-center">
        <p className="text-base font-semibold text-ink">{restaurantName}</p>
        {branchName ? <p className="text-[11px] text-muted">{branchName}</p> : null}
        <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted">Guest receipt</p>
      </div>

      <div className="space-y-1 text-[11px]">
        <div className="flex justify-between">
          <span className="text-muted">Order</span>
          <span className="font-mono font-semibold">{order.order_number}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted">Placed</span>
          <span>{formatDateTime(order.created_at)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted">Type</span>
          <span>{ORDER_TYPE_LABELS[order.type] ?? titleCase(order.type)}</span>
        </div>
        {order.table ? (
          <div className="flex justify-between">
            <span className="text-muted">Table</span>
            <span>{order.table.number}</span>
          </div>
        ) : null}
        <div className="flex justify-between">
          <span className="text-muted">Waiter</span>
          <span>{order.waiter?.name || '—'}</span>
        </div>
      </div>

      <div className="my-3 border-t border-dashed border-line" />

      <table className="w-full text-[11px]">
        <thead>
          <tr className="text-muted">
            <th className="pb-1 text-left font-medium">Item</th>
            <th className="pb-1 text-center font-medium">Qty</th>
            <th className="pb-1 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {(order.items ?? []).map((item) => (
            <tr key={item.id} className="border-t border-line/60">
              <td className="py-1.5 pr-2">
                <p>{item.product_name}</p>
                {item.variant_name ? <p className="text-[10px] text-muted">{item.variant_name}</p> : null}
                {item.modifiers?.map((modifier) => (
                  <p key={modifier.id} className="text-[10px] text-muted">
                    + {modifier.name}
                  </p>
                ))}
              </td>
              <td className="py-1.5 text-center align-top">{item.quantity}</td>
              <td className="py-1.5 text-right align-top">{formatCurrency(item.total, currency, { decimals: 2 })}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="my-3 border-t border-dashed border-line" />

      <div className="space-y-1 text-[11px]">
        <ReceiptRow label="Subtotal" value={formatCurrency(order.subtotal, currency)} />
        {Number(order.discount_amount) > 0 ? (
          <ReceiptRow label="Discount" value={`− ${formatCurrency(order.discount_amount, currency)}`} />
        ) : null}
        <ReceiptRow label="Tax" value={formatCurrency(order.tax_amount, currency)} />
        <ReceiptRow label="Service charge" value={formatCurrency(order.service_charge, currency)} />
        <div className="my-1.5 border-t border-line" />
        <div className="flex justify-between text-sm font-semibold">
          <span>Total</span>
          <span>{formatCurrency(order.total, currency)}</span>
        </div>
        <ReceiptRow label="Paid" value={formatCurrency(order.paid_amount, currency)} />
        <ReceiptRow
          label="Balance"
          value={formatCurrency(Math.max(0, Number(order.total) - Number(order.paid_amount)), currency)}
        />
      </div>

      <div className="mt-4 border-t border-dashed border-line pt-3 text-center text-[10px] leading-relaxed text-muted">
        <p className="flex items-center justify-center gap-1">
          <ReceiptText className="h-3 w-3" /> Payment status: {titleCase(order.payment_status)}
        </p>
        <p className="mt-1">Thank you for dining with us.</p>
        <p>Generated by GOSIKA RMS</p>
      </div>
    </div>
  )
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted">{label}</span>
      <span>{value}</span>
    </div>
  )
}
