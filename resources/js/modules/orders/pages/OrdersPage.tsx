import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowRight,
  Bike,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  CreditCard,
  Download,
  Eye,
  MoreHorizontal,
  Printer,
  QrCode,
  RefreshCw,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { PERMISSIONS } from '@/lib/permissions'
import {
  cn,
  downloadBlob,
  formatCurrency,
  formatDateTime,
  formatNumber,
  titleCase,
  todayISO,
} from '@/lib/utils'
import { normalizeApiError } from '@/lib/api/client'
import {
  Button,
  Card,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  ErrorState,
  Input,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
  TabsList,
  TabsTrigger,
  type Column,
  type SortState,
} from '@/components/ui'
import type { Order, OrderStatus, OrderType, PaymentStatus } from '@/types'
import { orderApi, orderKeys } from '@/modules/orders/api'
import {
  ORDER_NEXT_STATUS,
  ORDER_STATUS_TABS,
  ORDER_TYPE_LABELS,
  type OrderListParams,
} from '@/modules/orders/types'
import { CancelOrderDialog } from '@/modules/orders/components/CancelOrderDialog'
import { CheckoutDialog } from '@/modules/pos/components/CheckoutDialog'
import { ReceiptDialog } from '@/modules/pos/components/ReceiptDialog'
import type { CheckoutResponse } from '@/modules/pos/types'

type StatusFilter = OrderStatus | 'all'
type TypeFilter = OrderType | 'all'
type PaymentFilter = PaymentStatus | 'all'

export default function OrdersPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const canUpdate = useAuthStore((s) => s.hasPermission(PERMISSIONS.ORDER_UPDATE))
  const canCancel = useAuthStore((s) => s.hasPermission(PERMISSIONS.ORDER_CANCEL))
  const canProcessPayment = useAuthStore((s) => s.hasPermission(PERMISSIONS.PAYMENT_PROCESS))
  const canDiscount = useAuthStore((s) => s.hasPermission(PERMISSIONS.ORDER_DISCOUNT))
  const user = useAuthStore((s) => s.user)

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [type, setType] = useState<TypeFilter>('all')
  const [paymentStatus, setPaymentStatus] = useState<PaymentFilter>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<SortState>({ key: 'created_at', dir: 'desc' })
  const [cancelOrder, setCancelOrder] = useState<Order | null>(null)
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null)
  const [receiptOrderId, setReceiptOrderId] = useState<number | null>(null)
  const [receiptData, setReceiptData] = useState<CheckoutResponse | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchInput])

  const params = useMemo<OrderListParams>(
    () => ({
      search: search || undefined,
      status: status === 'all' ? undefined : status,
      type: type === 'all' ? undefined : type,
      payment_status: paymentStatus === 'all' ? undefined : paymentStatus,
      from: from || undefined,
      to: to || undefined,
      page,
      per_page: 15,
      sort_by: sort.key,
      sort_dir: sort.dir,
    }),
    [search, status, type, paymentStatus, from, to, page, sort],
  )

  const ordersQuery = useQuery({
    queryKey: orderKeys.list(params),
    queryFn: () => orderApi.list(params),
    placeholderData: (previous) => previous,
  })

  const receiptQuery = useQuery({
    queryKey: orderKeys.detail(receiptOrderId ?? 0),
    queryFn: () => orderApi.get(receiptOrderId!),
    enabled: receiptOrderId !== null,
  })

  const orders = ordersQuery.data?.data ?? []
  const meta = ordersQuery.data?.meta
  const hasFilters =
    Boolean(search) || status !== 'all' || type !== 'all' || paymentStatus !== 'all' || Boolean(from) || Boolean(to)

  const statusMutation = useMutation({
    mutationFn: ({ id, next }: { id: number; next: OrderStatus }) =>
      orderApi.changeStatus(id, { status: next }),
    onSuccess: (_data, variables) => {
      toast.success(`Order moved to ${titleCase(variables.next)}`)
      queryClient.invalidateQueries({ queryKey: orderKeys.all })
      queryClient.invalidateQueries({ queryKey: ['tables'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => orderApi.cancel(id, reason),
    onSuccess: () => {
      toast.success('Order cancelled')
      setCancelOrder(null)
      queryClient.invalidateQueries({ queryKey: orderKeys.all })
      queryClient.invalidateQueries({ queryKey: ['tables'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const existingReceiptData = useMemo<CheckoutResponse | null>(() => {
    const order = receiptQuery.data
    if (!order) return null

    const trackingToken = order.tracking_token
    return {
      order,
      payments: order.payments ?? [],
      receipt: {
        order_number: order.order_number,
        tracking_token: trackingToken,
        tracking_url: trackingToken ? `${window.location.origin}/track/${trackingToken}` : null,
        restaurant: user?.tenant?.name ?? 'Restaurant',
        logo_url: user?.tenant?.logo_url ?? null,
        show_logo: true,
        receipt_header: user?.tenant?.name ?? 'Restaurant',
        receipt_footer: 'Thank you for dining with us.',
        branch_name: order.branch?.name,
        cashier_name: user?.name ?? 'Cashier',
        issued_at: order.updated_at,
      },
    }
  }, [receiptQuery.data, user])

  const clearFilters = () => {
    setSearchInput('')
    setSearch('')
    setStatus('all')
    setType('all')
    setPaymentStatus('all')
    setFrom('')
    setTo('')
    setPage(1)
  }

  const handleSort = (key: string) => {
    setPage(1)
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'created_at' ? 'desc' : 'asc' },
    )
  }

  const exportCsv = () => {
    if (orders.length === 0) return
    const header = [
      'Order',
      'Type',
      'Table',
      'Customer',
      'Items',
      'Total',
      'Payment status',
      'Order status',
      'Created at',
    ]
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
    const lines = [
      header.map(escape).join(','),
      ...orders.map((order) =>
        [
          order.order_number,
          ORDER_TYPE_LABELS[order.type] ?? order.type,
          order.table?.number ?? '',
          order.customer?.name ?? 'Walk-in',
          order.items_count ?? order.items?.length ?? 0,
          Number(order.total).toFixed(2),
          order.payment_status,
          order.status,
          order.created_at,
        ]
          .map(escape)
          .join(','),
      ),
    ]
    downloadBlob(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }), `orders-${todayISO()}.csv`)
    toast.success(`Exported ${orders.length} orders from this page`)
  }

  const columns: Column<Order>[] = [
    {
      key: 'order_number',
      header: 'Order',
      sortable: true,
      cell: (order) => (
        <div className="min-w-[140px]">
          <p className="font-mono text-[13px] font-semibold text-ink">{order.order_number}</p>
          <p className="mt-0.5 text-[11px] text-muted">
            {order.items_count ?? order.items?.length ?? 0} items
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type / table',
      hideBelow: 'md',
      cell: (order) => (
        <div className="flex items-center gap-2.5">
          <OrderTypeIcon type={order.type} />
          <div>
            <p className="text-[13px] font-medium text-ink">{ORDER_TYPE_LABELS[order.type] ?? titleCase(order.type)}</p>
            <p className="text-[11px] text-muted">
              {order.table ? `Table ${order.table.number}` : 'No table'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      hideBelow: 'lg',
      cell: (order) => (
        <div className="max-w-[180px]">
          <p className="truncate text-[13px] text-ink">{order.customer?.name || 'Walk-in guest'}</p>
          {order.customer?.phone ? <p className="text-[11px] text-muted">{order.customer.phone}</p> : null}
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      sortable: true,
      cell: (order) => (
        <div>
          <p className="text-[13px] font-semibold tabular-nums text-ink">
            {formatCurrency(order.total, currency)}
          </p>
          <p className="text-[11px] text-muted">Paid {formatCurrency(order.paid_amount, currency)}</p>
        </div>
      ),
    },
    {
      key: 'payment_status',
      header: 'Payment',
      hideBelow: 'sm',
      cell: (order) => <StatusBadge status={order.payment_status} />,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (order) => {
        const nextStatuses = ORDER_NEXT_STATUS[order.status] ?? []
        if (!canUpdate || nextStatuses.length === 0) {
          return <StatusBadge status={order.status} />
        }

        return (
          <div onClick={(event) => event.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 px-2">
                  <StatusBadge status={order.status} />
                  <ChevronDown className="h-3.5 w-3.5 text-muted" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>Update status</DropdownMenuLabel>
                {nextStatuses.map((next) => (
                  <DropdownMenuItem
                    key={next}
                    disabled={statusMutation.isPending}
                    onSelect={() => statusMutation.mutate({ id: order.id, next })}
                  >
                    <ArrowRight className="h-4 w-4 text-muted" /> {titleCase(next)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )
      },
    },
    {
      key: 'created_at',
      header: 'Created',
      sortable: true,
      hideBelow: 'lg',
      cell: (order) => (
        <div className="text-xs text-muted">
          <p>{formatDateTime(order.created_at)}</p>
          {order.waiter?.name ? <p className="mt-0.5">by {order.waiter.name}</p> : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (order) => (
        <div className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
          {canProcessPayment && order.payment_status === 'unpaid' ? (
            <Button
              variant="accent"
              size="sm"
              onClick={() => setPaymentOrder(order)}
              title={`Record payment for ${order.order_number}`}
            >
              <CreditCard className="h-3.5 w-3.5" /> Pay
            </Button>
          ) : null}
          <Button
            variant="primary"
            size="sm"
            onClick={() => setReceiptOrderId(order.id)}
            title={`Print receipt for ${order.order_number}`}
          >
            <Printer className="h-3.5 w-3.5" /> Receipt
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${order.order_number}`}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>{order.order_number}</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => navigate(`/app/orders/${order.id}`)}>
                <Eye className="h-4 w-4 text-muted" /> View order
              </DropdownMenuItem>
              {canUpdate && ORDER_NEXT_STATUS[order.status]?.length > 0 ? (
                <>
                  <DropdownMenuSeparator />
                  {ORDER_NEXT_STATUS[order.status].map((next) => (
                    <DropdownMenuItem
                      key={next}
                      disabled={statusMutation.isPending}
                      onSelect={() => statusMutation.mutate({ id: order.id, next })}
                    >
                      <ArrowRight className="h-4 w-4 text-muted" /> Advance to {titleCase(next)}
                    </DropdownMenuItem>
                  ))}
                </>
              ) : null}
              {canCancel && order.status !== 'completed' && order.status !== 'cancelled' ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="danger" onSelect={() => setCancelOrder(order)}>
                    <X className="h-4 w-4" /> Cancel order
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ]

  const renderMobileCard = (order: Order) => {
    const nextStatuses = ORDER_NEXT_STATUS[order.status] ?? []
    const statusControl =
      canUpdate && nextStatuses.length > 0 ? (
        <div onClick={(event) => event.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 px-2">
                <StatusBadge status={order.status} />
                <ChevronDown className="h-3.5 w-3.5 text-muted" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Update status</DropdownMenuLabel>
              {nextStatuses.map((next) => (
                <DropdownMenuItem
                  key={next}
                  disabled={statusMutation.isPending}
                  onSelect={() => statusMutation.mutate({ id: order.id, next })}
                >
                  <ArrowRight className="h-4 w-4 text-muted" /> {titleCase(next)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : (
        <StatusBadge status={order.status} />
      )

    return (
      <div className="min-w-0 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-all font-mono text-[12px] font-semibold leading-4 text-ink">
              {order.order_number}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              {order.items_count ?? order.items?.length ?? 0} items
              {order.table ? ` · Table ${order.table.number}` : ''}
            </p>
          </div>
          {statusControl}
        </div>

        <div className="grid grid-cols-2 gap-3 border-y border-line py-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Total</p>
            <p className="mt-1 break-words text-[13px] font-semibold tabular-nums text-ink">
              {formatCurrency(order.total, currency)}
            </p>
            <p className="mt-0.5 text-[10px] text-muted">
              Paid {formatCurrency(order.paid_amount, currency)}
            </p>
          </div>
          <div className="min-w-0 text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Payment</p>
            <div className="mt-1 flex justify-end">
              <StatusBadge status={order.payment_status} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="max-w-[55%] truncate text-[11px] text-muted">
            {order.customer?.name || 'Walk-in guest'}
          </p>
          <div className="flex flex-wrap items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
            {canProcessPayment && order.payment_status === 'unpaid' ? (
              <Button
                variant="accent"
                size="sm"
                onClick={() => setPaymentOrder(order)}
              >
                <CreditCard className="h-3.5 w-3.5" /> Pay
              </Button>
            ) : null}
            <Button
              variant="primary"
              size="sm"
              onClick={() => setReceiptOrderId(order.id)}
            >
              <Printer className="h-3.5 w-3.5" /> Receipt
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${order.order_number}`}>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>{order.order_number}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => navigate(`/app/orders/${order.id}`)}>
                  <Eye className="h-4 w-4 text-muted" /> View order
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page-container">
      <PageHeader
        eyebrow="Operations"
        title="Orders"
        description="Every ticket from first tap to settled bill. Filter the service window, advance status or export the current page."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={exportCsv}
              disabled={orders.length === 0}
              title={orders.length === 0 ? 'No orders on this page to export' : undefined}
            >
              <Download className="h-4 w-4" /> Export page
            </Button>
            <Button variant="secondary" onClick={() => ordersQuery.refetch()} disabled={ordersQuery.isFetching}>
              <RefreshCw className={cn('h-4 w-4', ordersQuery.isFetching && 'animate-spin')} />
              Refresh
            </Button>
          </>
        }
      >
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            <span className="font-semibold text-ink">{formatNumber(meta?.total ?? orders.length)}</span> orders
          </span>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 font-medium text-forest transition-colors hover:bg-soft"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </PageHeader>

      <div className="space-y-4">
        <Tabs
          value={status}
          onValueChange={(value) => {
            setStatus(value as StatusFilter)
            setPage(1)
          }}
        >
          <div className="overflow-x-auto pb-1">
            <TabsList className="w-max">
              {ORDER_STATUS_TABS.map((tab) => (
                <TabsTrigger key={tab.value} value={tab.value}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>

        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-surface p-3 shadow-card">
          <SearchInput
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Search order number, customer…"
            containerClassName="w-full sm:w-64"
          />
          <Select
            value={type}
            onChange={(event) => {
              setType(event.target.value as TypeFilter)
              setPage(1)
            }}
            className="w-[calc(50%-0.25rem)] sm:w-40"
            aria-label="Filter by order type"
          >
            <option value="all">All types</option>
            <option value="dine_in">Dine in</option>
            <option value="takeaway">Takeaway</option>
            <option value="delivery">Delivery</option>
            <option value="qr">QR order</option>
          </Select>
          <Select
            value={paymentStatus}
            onChange={(event) => {
              setPaymentStatus(event.target.value as PaymentFilter)
              setPage(1)
            }}
            className="w-[calc(50%-0.25rem)] sm:w-40"
            aria-label="Filter by payment status"
          >
            <option value="all">Any payment</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
            <option value="refunded">Refunded</option>
          </Select>
          <div className="flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-muted" />
            <Input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => {
                setFrom(event.target.value)
                setPage(1)
              }}
              className="w-36"
              aria-label="From date"
            />
            <span className="text-xs text-muted">to</span>
            <Input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => {
                setTo(event.target.value)
                setPage(1)
              }}
              className="w-36"
              aria-label="To date"
            />
          </div>
        </div>

        <Card className="overflow-hidden">
          {ordersQuery.isError ? (
            <ErrorState
              description={normalizeApiError(ordersQuery.error).message}
              onRetry={() => ordersQuery.refetch()}
            />
          ) : (
            <>
              <DataTable
                columns={columns}
                data={ordersQuery.isLoading ? undefined : orders}
                loading={ordersQuery.isLoading}
                rowKey={(order) => order.id}
                onRowClick={(order) => navigate(`/app/orders/${order.id}`)}
                sort={sort}
                onSortChange={handleSort}
                mobileCard={renderMobileCard}
                emptyTitle={hasFilters ? 'No orders match these filters' : 'No orders yet'}
                emptyDescription={
                  hasFilters
                    ? 'Adjust the service window, status or search term.'
                    : 'Orders will appear here as soon as the first ticket is created.'
                }
                emptyIcon={<ClipboardList />}
                emptyAction={
                  hasFilters ? (
                    <Button variant="secondary" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : undefined
                }
              />
              {orders.length > 0 ? (
                <div className="flex justify-center border-t border-line px-4 py-3 sm:justify-end">
                  <Pagination meta={meta} page={page} onPageChange={setPage} totalLabel="orders" />
                </div>
              ) : null}
            </>
          )}
        </Card>
      </div>

      <CancelOrderDialog
        open={Boolean(cancelOrder)}
        onOpenChange={(open) => {
          if (!open) setCancelOrder(null)
        }}
        orderNumber={cancelOrder?.order_number}
        loading={cancelMutation.isPending}
        onConfirm={(reason) => {
          if (cancelOrder) cancelMutation.mutate({ id: cancelOrder.id, reason })
        }}
      />

      <CheckoutDialog
        open={Boolean(paymentOrder)}
        onOpenChange={(open) => {
          if (!open) setPaymentOrder(null)
        }}
        order={paymentOrder}
        currency={currency}
        canDiscount={canDiscount}
        initialDiscount={0}
        onSuccess={(response) => {
          setReceiptData(response)
          setPaymentOrder(null)
          queryClient.invalidateQueries({ queryKey: orderKeys.all })
          queryClient.invalidateQueries({ queryKey: ['payments'] })
        }}
      />

      <ReceiptDialog
        open={receiptData !== null || receiptOrderId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setReceiptData(null)
            setReceiptOrderId(null)
          }
        }}
        data={receiptData ?? existingReceiptData}
        currency={currency}
        canCreate={false}
        showNewOrder={false}
        onNewOrder={() => undefined}
      />
    </div>
  )
}

function OrderTypeIcon({ type }: { type: OrderType }) {
  const config: Record<OrderType, { icon: React.ReactNode; className: string }> = {
    dine_in: {
      icon: <UtensilsCrossed className="h-3.5 w-3.5" />,
      className: 'bg-soft text-forest',
    },
    takeaway: {
      icon: <ShoppingBag className="h-3.5 w-3.5" />,
      className: 'bg-accent-50 text-accent-600',
    },
    delivery: {
      icon: <Bike className="h-3.5 w-3.5" />,
      className: 'bg-[#EAF1FB] text-[#2563EB]',
    },
    qr: {
      icon: <QrCode className="h-3.5 w-3.5" />,
      className: 'bg-[#F3EEFB] text-[#7C3AED]',
    },
  }
  const item = config[type] ?? config.dine_in
  return (
    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', item.className)}>
      {item.icon}
    </span>
  )
}
