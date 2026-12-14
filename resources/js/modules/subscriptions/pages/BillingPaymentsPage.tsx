import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import {
  Button,
  Card,
  CardContent,
  DataTable,
  ErrorState,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency, formatDateTime, titleCase } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import { billingApi } from '../api'
import type { BillingPaymentRecord } from '../types'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'paid', label: 'Paid' },
  { value: 'pending', label: 'Pending' },
  { value: 'initiated', label: 'Initiated' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'partially_refunded', label: 'Partially Refunded' },
]

export default function BillingPaymentsPage() {
  const defaultCurrency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')

  const query = useQuery({
    queryKey: ['billing', 'payments', { page, status, search }],
    queryFn: () =>
      billingApi.listPayments({
        page,
        per_page: 15,
        status: status || undefined,
        search: search || undefined,
      }),
  })

  const columns: Column<BillingPaymentRecord>[] = [
    {
      key: 'reference',
      header: 'Reference',
      cell: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-ink">{row.reference}</p>
          {row.transaction_id ? (
            <p className="font-mono text-[11px] text-muted">{row.transaction_id}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'invoice',
      header: 'Invoice',
      cell: (row) =>
        row.invoice_id ? (
          <Link
            to={`/app/billing/invoices/${row.invoice_id}`}
            className="inline-flex items-center gap-1 font-medium text-forest hover:underline"
          >
            {row.invoice_number || `#${row.invoice_id}`}
          </Link>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: 'method',
      header: 'Method',
      cell: (row) => <span className="text-ink">{titleCase(row.method)}</span>,
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      cell: (row) => (
        <span className="font-medium tabular-nums">
          {formatCurrency(row.amount, row.currency || defaultCurrency)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'paid_at',
      header: 'Date',
      hideBelow: 'md',
      cell: (row) => (
        <span className="text-muted">{formatDateTime(row.paid_at || row.created_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        row.invoice_id ? (
          <Link to={`/app/billing/invoices/${row.invoice_id}`}>
            <Button size="sm" variant="ghost">
              Receipt <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </Link>
        ) : null,
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Payment History"
        description="Review all subscription payment transactions and view invoice receipts."
        actions={
          <Link to="/app/billing">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" /> Back to Billing
            </Button>
          </Link>
        }
      />

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-[220px] flex-1">
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value)
                setPage(1)
              }}
              placeholder="Search by reference or transaction ID..."
            />
          </div>
          <div className="w-48">
            <Select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                setPage(1)
              }}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {query.isError ? (
        <ErrorState
          title="Could not load payment history"
          description={normalizeApiError(query.error).message}
          onRetry={() => query.refetch()}
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <DataTable
              columns={columns}
              data={query.data?.data ?? []}
              loading={query.isLoading}
              rowKey={(row) => String(row.id)}
              emptyTitle="No payments yet"
              emptyDescription="Your subscription payment transactions will appear here."
            />
            {query.data?.meta ? (
              <Pagination meta={query.data.meta} page={page} onPageChange={setPage} />
            ) : null}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
