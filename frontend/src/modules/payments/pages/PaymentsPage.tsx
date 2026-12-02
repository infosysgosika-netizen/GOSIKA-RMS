import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Banknote, CreditCard, Plus, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  StatCard,
  StatusBadge,
  Textarea,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { PERMISSIONS } from '@/lib/permissions'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { orderApi } from '@/modules/orders/api'
import { useAuthStore } from '@/stores/auth-store'
import { paymentsApi } from '../api'
import { PAYMENT_METHODS, paymentMethodLabel, type PaymentRow } from '../types'

export default function PaymentsPage() {
  const queryClient = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const canProcess = useAuthStore((s) => s.hasPermission(PERMISSIONS.PAYMENT_PROCESS))
  const canRefund = useAuthStore((s) => s.hasPermission(PERMISSIONS.PAYMENT_REFUND))

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [method, setMethod] = useState('all')
  const [page, setPage] = useState(1)

  const [recordOpen, setRecordOpen] = useState(false)
  const [orderId, setOrderId] = useState('')
  const [recordMethod, setRecordMethod] = useState('cash')
  const [recordAmount, setRecordAmount] = useState('')
  const [recordRef, setRecordRef] = useState('')

  const [refundTarget, setRefundTarget] = useState<PaymentRow | null>(null)
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReason, setRefundReason] = useState('')

  const query = useQuery({
    queryKey: ['payments', { search, status, method, page }],
    queryFn: () =>
      paymentsApi.list({
        search: search || undefined,
        status: status === 'all' ? undefined : status,
        method: method === 'all' ? undefined : method,
        page,
        per_page: 20,
      }),
  })

  const unpaidOrdersQuery = useQuery({
    queryKey: ['orders', 'unpaid-options'],
    queryFn: () => orderApi.list({ payment_status: 'unpaid', per_page: 50 }),
    enabled: recordOpen,
  })

  const recordMutation = useMutation({
    mutationFn: () =>
      paymentsApi.record({
        order_id: Number(orderId),
        method: recordMethod,
        amount: Number(recordAmount),
        reference: recordRef.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Payment recorded')
      queryClient.invalidateQueries({ queryKey: ['payments'] })
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      setRecordOpen(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const refundMutation = useMutation({
    mutationFn: () =>
      paymentsApi.refund(refundTarget!.id, {
        amount: Number(refundAmount),
        reason: refundReason.trim(),
      }),
    onSuccess: () => {
      toast.success('Refund processed')
      queryClient.invalidateQueries({ queryKey: ['payments'] })
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      setRefundTarget(null)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const summary = query.data?.summary ?? {}
  const collected = Number(summary.collected ?? summary.collected_today ?? 0)
  const pending = Number(summary.pending ?? summary.pending_amount ?? 0)
  const refunded = Number(summary.refunded ?? summary.refunded_amount ?? 0)

  const columns: Column<PaymentRow>[] = [
    {
      key: 'reference',
      header: 'Reference',
      cell: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-ink">{row.reference}</p>
          {row.order ? (
            <Link to={`/app/orders/${row.order.id}`} className="text-xs text-forest hover:underline">
              {row.order.order_number}
            </Link>
          ) : null}
        </div>
      ),
    },
    {
      key: 'method',
      header: 'Method',
      cell: (row) => <Badge variant="outline">{paymentMethodLabel(row.method)}</Badge>,
    },
    {
      key: 'amount',
      header: 'Amount',
      cell: (row) => (
        <div>
          <span className="font-mono font-semibold tabular-nums">
            {formatCurrency(row.amount, currency)}
          </span>
          {Number(row.refunded_amount ?? 0) > 0 ? (
            <p className="text-[11px] text-[#B03A2E]">
              Refunded {formatCurrency(Number(row.refunded_amount), currency)}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'paid_at',
      header: 'Paid at',
      hideBelow: 'md',
      cell: (row) => (
        <span className="text-xs text-muted">{formatDateTime(row.paid_at ?? row.created_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        canRefund && (row.status === 'paid' || (row.status as string) === 'completed') ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setRefundTarget(row)
              setRefundAmount(String(Math.max(0, Number(row.amount) - Number(row.refunded_amount ?? 0))))
              setRefundReason('')
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Refund
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Payments"
        description="Track order settlements across Cash, eSewa, Khalti, Fonepay, Card, and Bank transfers."
        actions={
          canProcess ? (
            <Button
              onClick={() => {
                setOrderId('')
                setRecordMethod('cash')
                setRecordAmount('')
                setRecordRef('')
                setRecordOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> Record payment
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total collected" value={formatCurrency(collected, currency)} tone="default" icon={<Banknote className="h-4 w-4" />} />
        <StatCard label="Pending verification" value={formatCurrency(pending, currency)} icon={<CreditCard className="h-4 w-4" />} />
        <StatCard label="Total refunded" value={formatCurrency(refunded, currency)} tone="accent" icon={<RotateCcw className="h-4 w-4" />} />
      </div>

      <Card>
        <CardHeader>
          <SearchInput
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
            placeholder="Search reference or order #..."
            className="w-64"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={method}
              onChange={(e) => {
                setMethod(e.target.value)
                setPage(1)
              }}
              className="w-40"
            >
              <option value="all">All methods</option>
              {PAYMENT_METHODS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
            <Select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                setPage(1)
              }}
              className="w-36"
            >
              <option value="all">All statuses</option>
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
              <option value="refunded">Refunded</option>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {query.isError ? (
            <ErrorState
              title="Could not load payments"
              description={normalizeApiError(query.error).message}
              onRetry={() => query.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={query.data?.data ?? []}
              loading={query.isLoading}
              rowKey={(row) => row.id}
              emptyIcon={<CreditCard />}
              emptyTitle="No payment transactions found"
              emptyDescription="Payments processed through POS or manual collection will appear here."
            />
          )}
        </CardContent>
        {query.data?.meta ? <Pagination page={page} meta={query.data.meta} onPageChange={setPage} /> : null}
      </Card>

      <Dialog open={recordOpen} onOpenChange={setRecordOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record order payment</DialogTitle>
            <DialogDescription>Apply a verified payment against an unpaid or partial order.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              recordMutation.mutate()
            }}
          >
            <FormField label="Order" required>
              <Select
                value={orderId}
                onChange={(e) => {
                  setOrderId(e.target.value)
                  const selected = unpaidOrdersQuery.data?.data?.find((o) => String(o.id) === e.target.value)
                  if (selected) setRecordAmount(String(Math.max(0, selected.total - selected.paid_amount)))
                }}
                required
              >
                <option value="">Select an open order...</option>
                {(unpaidOrdersQuery.data?.data ?? []).map((order) => (
                  <option key={order.id} value={order.id}>
                    {order.order_number} · Due {formatCurrency(order.total - order.paid_amount, currency)}
                  </option>
                ))}
              </Select>
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Payment method" required>
                <Select value={recordMethod} onChange={(e) => setRecordMethod(e.target.value)}>
                  {PAYMENT_METHODS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Amount" required>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={recordAmount}
                  onChange={(e) => setRecordAmount(e.target.value)}
                  required
                />
              </FormField>
            </div>
            <FormField label="Gateway / transaction reference">
              <Input value={recordRef} onChange={(e) => setRecordRef(e.target.value)} placeholder="e.g. TXN-9921" />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setRecordOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={recordMutation.isPending}>
                Record payment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(refundTarget)} onOpenChange={(open) => !open && setRefundTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Issue refund · {refundTarget?.reference}</DialogTitle>
            <DialogDescription>Refunds are audited and update order payment balances.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              refundMutation.mutate()
            }}
          >
            <FormField label="Refund amount" required>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Refund reason" required>
              <Textarea
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                rows={3}
                placeholder="Reason for refunding this transaction..."
                required
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setRefundTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={refundMutation.isPending}>
                Confirm refund
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
