import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, CreditCard, Download, Eye, Printer } from 'lucide-react'
import { toast } from 'sonner'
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
import { submitEpayForm } from '@/lib/esewa'
import { PERMISSIONS } from '@/lib/permissions'
import { formatCurrency, formatDate } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import { billingApi } from '../api'
import type { BillingInvoice } from '../types'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partially_paid', label: 'Partially Paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'void', label: 'Void' },
]

export default function BillingInvoicesPage() {
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SUBSCRIPTION_MANAGE))
  const defaultCurrency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')

  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['billing', 'invoices', { page, status, search }],
    queryFn: () =>
      billingApi.listInvoices({
        page,
        per_page: 15,
        status: status || undefined,
        search: search || undefined,
      }),
  })

  const payInvoice = useMutation({
    mutationFn: (id: number | string) => billingApi.payInvoice(id),
    onSuccess: (result) => {
      if (!result.payment) {
        toast.error('Online payment is not available for this invoice.')
        return
      }
      submitEpayForm(result.payment.form_url, result.payment.fields)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const handleDownloadPdf = async (invoice: BillingInvoice) => {
    const key = String(invoice.id)
    setDownloadingId(key)
    try {
      await billingApi.downloadInvoicePdf(
        invoice.id,
        `${invoice.invoice_number || `invoice-${invoice.id}`}.pdf`,
      )
    } catch (error) {
      toast.error(normalizeApiError(error).message)
    } finally {
      setDownloadingId(null)
    }
  }

  const columns: Column<BillingInvoice>[] = [
    {
      key: 'invoice',
      header: 'Invoice',
      cell: (row) => (
        <div>
          <Link
            to={`/app/billing/invoices/${row.id}`}
            className="font-medium text-ink hover:text-forest hover:underline"
          >
            {row.invoice_number || row.reference || `#${row.id}`}
          </Link>
          {row.period_start ? (
            <p className="text-xs text-muted">
              {formatDate(row.period_start)} – {formatDate(row.period_end)}
            </p>
          ) : null}
        </div>
      ),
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
      key: 'issued',
      header: 'Issued',
      hideBelow: 'md',
      cell: (row) => <span className="text-muted">{formatDate(row.issued_at)}</span>,
    },
    {
      key: 'due',
      header: 'Due Date',
      hideBelow: 'lg',
      cell: (row) => <span className="text-muted">{formatDate(row.due_at)}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => {
        const isPayable = !['paid', 'void', 'cancelled', 'refunded'].includes(
          row.status?.toLowerCase?.() ?? '',
        )
        return (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Link to={`/app/billing/invoices/${row.id}`}>
              <Button size="sm" variant="ghost">
                <Eye className="h-3.5 w-3.5" /> View
              </Button>
            </Link>
            <Button
              size="sm"
              variant="ghost"
              loading={downloadingId === String(row.id)}
              onClick={() => handleDownloadPdf(row)}
            >
              <Download className="h-3.5 w-3.5" /> PDF
            </Button>
            <Link to={`/app/billing/invoices/${row.id}?print=1`}>
              <Button size="sm" variant="ghost">
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
            </Link>
            {canManage && isPayable ? (
              <Button
                size="sm"
                variant="outline"
                loading={payInvoice.isPending}
                onClick={() => payInvoice.mutate(row.id)}
              >
                <CreditCard className="h-3.5 w-3.5" /> Pay now
              </Button>
            ) : null}
          </div>
        )
      },
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Billing Invoices"
        description="Search, view, print, download, and pay your subscription invoices."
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
              placeholder="Search by invoice number..."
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
          title="Could not load invoices"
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
              emptyTitle="No invoices found"
              emptyDescription="Try adjusting your search or status filter."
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
