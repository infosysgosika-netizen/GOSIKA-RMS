import { useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  BadgeDollarSign,
  CheckCircle2,
  Clock,
  Eye,
  MoreHorizontal,
  RotateCcw,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataTable, type Column } from '@/components/ui/data-table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input, Select } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { Pagination } from '@/components/ui/pagination'
import { StatCard } from '@/components/ui/stat-card'
import { StatSkeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/ui/status-badge'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency, formatDate, titleCase } from '@/lib/utils'
import type { PlatformPayment } from '@/types'
import { platformApi } from '../api'
import type { PaymentSummary } from '../types'
import { BusinessCategorySelect } from '../components/BusinessCategorySelect'
import { FilterTabs } from '../components/primitives'
import { RefundPaymentDialog } from '../components/RefundPaymentDialog'

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'paid', label: 'Paid' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
]

const METHODS = ['cash', 'card', 'esewa', 'khalti', 'fonepay', 'bank_transfer', 'other']

export default function PlatformPaymentsPage() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('all')
  const [method, setMethod] = useState('')
  const [businessType, setBusinessType] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [refundTarget, setRefundTarget] = useState<PlatformPayment | null>(null)

  const params = {
    page,
    per_page: 15,
    status: status === 'all' ? undefined : status,
    method: method || undefined,
    business_type: businessType || undefined,
    from: from || undefined,
    to: to || undefined,
  }

  const payments = useQuery({
    queryKey: ['platform', 'payments', params],
    queryFn: () => platformApi.listPayments(params),
    placeholderData: keepPreviousData,
  })

  const summary = useQuery({
    queryKey: ['platform', 'payments', 'summary', { method, from, to }],
    queryFn: async (): Promise<PaymentSummary> => {
      const response = await platformApi.listPayments({
        per_page: 100,
        page: 1,
        method: method || undefined,
    business_type: businessType || undefined,
        from: from || undefined,
        to: to || undefined,
      })
      return response.data.reduce<PaymentSummary>(
        (totals, payment) => {
          const amount = Number(payment.amount ?? 0)
          if (payment.status === 'paid') totals.collected += amount
          if (payment.status === 'pending') totals.pending += amount
          if (payment.status === 'refunded') totals.refunded += amount
          return totals
        },
        { collected: 0, pending: 0, refunded: 0 },
      )
    },
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['platform', 'payments'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] })
  }

  const verify = useMutation({
    mutationFn: (id: number) => platformApi.verifyGatewayPayment(id),
    onSuccess: (payment) => {
      toast.success(`Payment ${payment.reference} verified with gateway`)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const refund = useMutation({
    mutationFn: ({ id, amount, reason }: { id: number; amount: number; reason: string }) =>
      platformApi.refundPayment(id, { amount, reason }),
    onSuccess: (payment) => {
      toast.success(`Refund recorded for ${payment.reference}`)
      setRefundTarget(null)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const hasFilters = Boolean(method || from || to || status !== 'all')

  const columns: Column<PlatformPayment>[] = [
    {
      key: 'reference',
      header: 'Reference',
      cell: (row) => (
        <Link to={`/platform/payments/${row.id}`} className="font-mono text-xs font-semibold text-forest hover:underline">
          {row.reference}
        </Link>
      ),
    },
    {
      key: 'restaurant',
      header: 'Business',
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium text-ink">{row.tenant?.name ?? '—'}</p>
          <p className="truncate text-[11px] text-muted">{row.tenant?.slug ? `/${row.tenant.slug}` : ''}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      cell: (row) => (
        <span className="tabular-nums text-[13px] font-semibold text-ink">
          {formatCurrency(row.amount, row.currency)}
        </span>
      ),
    },
    {
      key: 'method',
      header: 'Method',
      hideBelow: 'md',
      cell: (row) => <span className="text-[13px]">{titleCase(row.method)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'paid_at',
      header: 'Paid at',
      hideBelow: 'lg',
      cell: (row) => <span className="text-xs text-muted">{formatDate(row.paid_at)}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => {
        const canVerify = row.status === 'pending' && (row.method === 'esewa' || row.gateway === 'esewa')
        const canRefund = row.status === 'paid'
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for payment ${row.reference}`}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Manage</DropdownMenuLabel>
              <DropdownMenuItem asChild>
                <Link to={`/platform/payments/${row.id}`}>
                  <Eye className="h-4 w-4" /> View details
                </Link>
              </DropdownMenuItem>
              {canVerify ? (
                <DropdownMenuItem
                  onSelect={() => verify.mutate(row.id)}
                  disabled={verify.isPending && verify.variables === row.id}
                >
                  <CheckCircle2 className="h-4 w-4" /> Verify with eSewa
                </DropdownMenuItem>
              ) : null}
              {canRefund ? (
                <DropdownMenuItem variant="danger" onSelect={() => setRefundTarget(row)}>
                  <RotateCcw className="h-4 w-4" /> Refund payment
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      },
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Platform"
        title="Payments"
        description="Subscription payments collected from businesses, including verification and refunds."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {summary.isLoading ? (
          <>
            <StatSkeleton />
            <StatSkeleton />
            <StatSkeleton />
          </>
        ) : (
          <>
            <StatCard
              label="Collected"
              value={formatCurrency(summary.data?.collected ?? 0, 'NPR', { compact: true, decimals: 0 })}
              hint="verified payments"
              icon={<BadgeDollarSign />}
              tone="accent"
            />
            <StatCard
              label="Pending"
              value={formatCurrency(summary.data?.pending ?? 0, 'NPR', { compact: true, decimals: 0 })}
              hint="awaiting verification"
              icon={<Clock />}
            />
            <StatCard
              label="Refunded"
              value={formatCurrency(summary.data?.refunded ?? 0, 'NPR', { compact: true, decimals: 0 })}
              hint="returned to businesses"
              icon={<RotateCcw />}
            />
          </>
        )}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
          <FilterTabs
            items={STATUS_TABS}
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
          />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <BusinessCategorySelect
              value={businessType}
              onChange={(value) => {
                setBusinessType(value)
                setPage(1)
              }}
              className="sm:w-44"
            />
            <Select
              value={method}
              onChange={(event) => {
                setMethod(event.target.value)
                setPage(1)
              }}
              aria-label="Filter by method"
              className="sm:w-40"
            >
              <option value="">All methods</option>
              {METHODS.map((value) => (
                <option key={value} value={value}>
                  {titleCase(value)}
                </option>
              ))}
            </Select>
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value)
                  setPage(1)
                }}
                aria-label="From date"
                className="sm:w-40"
              />
              <span className="text-xs text-muted">to</span>
              <Input
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value)
                  setPage(1)
                }}
                aria-label="To date"
                className="sm:w-40"
              />
            </div>
            {hasFilters ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStatus('all')
                  setMethod('')
                  setBusinessType('')
                  setFrom('')
                  setTo('')
                  setPage(1)
                }}
              >
                Clear
              </Button>
            ) : null}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={payments.data?.data ?? []}
          loading={payments.isLoading}
          rowKey={(row) => row.id}
          emptyIcon={<BadgeDollarSign />}
          emptyTitle="No payments found"
          emptyDescription={
            hasFilters
              ? 'No payments match the selected status, method or date range.'
              : 'Payments will appear here as businesses are billed.'
          }
        />

        {payments.isError ? (
          <div className="border-t border-line px-5 py-3 text-xs text-danger">
            {normalizeApiError(payments.error).message}{' '}
            <button className="font-semibold underline" onClick={() => payments.refetch()}>
              Retry
            </button>
          </div>
        ) : null}

        <div className="border-t border-line px-5 py-3">
          <Pagination
            meta={payments.data?.meta}
            page={page}
            onPageChange={setPage}
            totalLabel="payments"
          />
        </div>
      </Card>

      <RefundPaymentDialog
        open={Boolean(refundTarget)}
        onOpenChange={(open) => {
          if (!open) setRefundTarget(null)
        }}
        payment={refundTarget}
        onSubmit={async ({ amount, reason }) => {
          if (!refundTarget) return
          await refund.mutateAsync({ id: refundTarget.id, amount, reason })
        }}
      />
    </div>
  )
}
