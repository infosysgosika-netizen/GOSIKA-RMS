import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Download, Eye, Mail, MoreHorizontal, Plus, Printer, ReceiptText, Trash2, Wallet, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataTable, type Column } from '@/components/ui/data-table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { FormField } from '@/components/ui/form-field'
import { Input, Select, Textarea } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { Pagination } from '@/components/ui/pagination'
import { SearchInput } from '@/components/ui/search-input'
import { StatusBadge } from '@/components/ui/status-badge'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency, formatDate, titleCase } from '@/lib/utils'
import { platformApi } from '../api'
import { useDebouncedValue } from '../components/hooks'
import { BusinessCategorySelect } from '../components/BusinessCategorySelect'
import { FilterTabs } from '../components/primitives'
import { toPrintableInvoiceDetail } from '../components/invoiceAdapter'
import type { ManualInvoiceLineItemPayload, PlatformInvoice } from '../types'

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'open', label: 'Open' },
  { value: 'partially_paid', label: 'Partially paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
  { value: 'cancelled', label: 'Cancelled' },
]

export default function PlatformInvoicesPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [businessType, setBusinessType] = useState('')
  const debouncedSearch = useDebouncedValue(search)
  const [page, setPage] = useState(1)

  const [createOpen, setCreateOpen] = useState(false)
  const [tenantId, setTenantId] = useState('')
  const [type, setType] = useState<'manual' | 'subscription' | 'adjustment' | 'setup' | 'addon'>('manual')
  const [dueAt, setDueAt] = useState('')
  const [taxPercent, setTaxPercent] = useState('13')
  const [discountAmount, setDiscountAmount] = useState('0')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<ManualInvoiceLineItemPayload[]>([{ description: '', quantity: 1, unit_price: 0 }])

  const [offlineTarget, setOfflineTarget] = useState<PlatformInvoice | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState('bank_transfer')
  const [payRef, setPayRef] = useState('')
  const [payNotes, setPayNotes] = useState('')

  const [cancelTarget, setCancelTarget] = useState<PlatformInvoice | null>(null)
  const [cancelReason, setCancelReason] = useState('')

  const params = {
    page,
    per_page: 15,
    status: status === 'all' ? undefined : status,
    search: debouncedSearch || undefined,
    business_type: businessType || undefined,
  }

  const invoices = useQuery({
    queryKey: ['platform', 'invoices', params],
    queryFn: () => platformApi.listInvoices(params),
    placeholderData: keepPreviousData,
  })

  const restaurants = useQuery({
    queryKey: ['platform', 'restaurants', 'select-list'],
    queryFn: () => platformApi.listRestaurants({ per_page: 100 }),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['platform', 'invoices'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'billing'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'payments'] })
  }

  const createMutation = useMutation({
    mutationFn: () =>
      platformApi.createInvoice({
        tenant_id: Number(tenantId),
        type,
        due_at: dueAt || undefined,
        tax_percent: Number(taxPercent) || 0,
        discount_amount: Number(discountAmount) || 0,
        notes: notes || undefined,
        items: items.filter((item) => item.description.trim() !== ''),
      }),
    onSuccess: (inv) => {
      toast.success(`Invoice ${inv.invoice_number} created`)
      setCreateOpen(false)
      setItems([{ description: '', quantity: 1, unit_price: 0 }])
      setNotes('')
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const offlineMutation = useMutation({
    mutationFn: () =>
      platformApi.recordOfflinePayment(offlineTarget!.id, {
        amount: Number(payAmount),
        method: payMethod,
        gateway_reference: payRef || undefined,
        notes: payNotes || undefined,
      }),
    onSuccess: () => {
      toast.success('Offline payment recorded')
      setOfflineTarget(null)
      setPayRef('')
      setPayNotes('')
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const cancelMutation = useMutation({
    mutationFn: () => platformApi.cancelInvoice(cancelTarget!.id, cancelReason),
    onSuccess: () => {
      toast.success('Invoice cancelled')
      setCancelTarget(null)
      setCancelReason('')
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const sendMutation = useMutation({
    mutationFn: (id: number) => platformApi.sendInvoiceEmail(id),
    onSuccess: (res) => toast.success(`Invoice email queued for ${res.recipient}`),
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const openOfflinePayment = async (row: PlatformInvoice) => {
    try {
      const current = toPrintableInvoiceDetail(await platformApi.getInvoice(row.id))
      if (['paid', 'cancelled', 'refunded'].includes(current.status)) {
        toast.error(`This invoice is already ${current.status}.`)
        queryClient.invalidateQueries({ queryKey: ['platform', 'invoices'] })
        return
      }
      const balanceDue = Number(current.balance_due ?? 0) > 0
        ? Number(current.balance_due)
        : Number(current.total ?? 0)
      setOfflineTarget({ ...row, balance_due: balanceDue })
      setPayAmount(String(balanceDue))
    } catch (error) {
      toast.error(normalizeApiError(error).message)
    }
  }

  const columns: Column<PlatformInvoice>[] = [
    {
      key: 'number',
      header: 'Invoice',
      cell: (row) => (
        <Link to={`/platform/invoices/${row.id}`} className="font-mono text-xs font-semibold text-forest hover:underline">
          {row.number}
        </Link>
      ),
    },
    {
      key: 'tenant',
      header: 'Business',
      cell: (row) => (
        <div>
          <p className="text-[13px] font-medium text-ink">{row.tenant?.name ?? '—'}</p>
          <p className="text-[11px] text-muted">{row.plan_name ?? titleCase(row.type)}</p>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      cell: (row) => <span className="font-semibold">{formatCurrency(row.total, row.currency)}</span>,
    },
    {
      key: 'balance_due',
      header: 'Balance due',
      align: 'right',
      hideBelow: 'md',
      cell: (row) => <span className="text-xs text-muted">{formatCurrency(row.balance_due, row.currency)}</span>,
    },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'issued_at',
      header: 'Issued',
      hideBelow: 'lg',
      cell: (row) => <span className="text-xs text-muted">{formatDate(row.issued_at)}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => {
        const canPay = !['paid', 'cancelled', 'refunded'].includes(row.status)
        return (
          <div className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
            {canPay ? (
              <Button
                variant="accent"
                size="sm"
                onClick={() => void openOfflinePayment(row)}
              >
                <Wallet className="h-3.5 w-3.5" /> Pay
              </Button>
            ) : null}
            {row.status === 'paid' ? (
              <Button
                variant="secondary"
                size="sm"
                loading={sendMutation.isPending}
                onClick={() => sendMutation.mutate(row.id)}
              >
                <Mail className="h-3.5 w-3.5" /> Send receipt
              </Button>
            ) : null}
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate(`/platform/invoices/${row.id}?print=1`)}
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.number}`}>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>Invoice</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <Link to={`/platform/invoices/${row.id}`}>
                    <Eye className="h-4 w-4" /> View details
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => platformApi.downloadInvoicePdf(row.id, `invoice-${row.number}.pdf`)}>
                  <Download className="h-4 w-4" /> Download PDF
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => sendMutation.mutate(row.id)}>
                  <Mail className="h-4 w-4" /> Send email
                </DropdownMenuItem>
                {canPay ? (
                  <DropdownMenuItem variant="danger" onSelect={() => setCancelTarget(row)}>
                    <XCircle className="h-4 w-4" /> Cancel invoice
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )
      },
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Platform Billing"
        title="Invoices"
        description="Manage subscription and manual invoices, PDFs, emails, and offline payment recording."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Create invoice
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
          <FilterTabs items={STATUS_TABS} value={status} onChange={(v) => { setStatus(v); setPage(1) }} />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <BusinessCategorySelect
              value={businessType}
              onChange={(v) => {
                setBusinessType(v)
                setPage(1)
              }}
            />
            <SearchInput
              value={search}
              onChange={(v) => { setSearch(v); setPage(1) }}
              placeholder="Search invoice # or business…"
              containerClassName="sm:w-64"
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          data={invoices.data?.data ?? []}
          loading={invoices.isLoading}
          rowKey={(row) => row.id}
          emptyIcon={<ReceiptText />}
          emptyTitle="No invoices found"
          emptyDescription="Invoices will appear as subscriptions are billed or manual invoices are created."
        />

        <div className="border-t border-line px-5 py-3">
          <Pagination meta={invoices.data?.meta} page={page} onPageChange={setPage} totalLabel="invoices" />
        </div>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Create manual invoice</DialogTitle>
            <DialogDescription>Issue a custom invoice for a business. Totals are calculated on the backend.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Business" required>
                <Select value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
                  <option value="">Select business</option>
                  {(restaurants.data?.data ?? []).map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Invoice type">
                <Select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
                  <option value="manual">Manual</option>
                  <option value="setup">Onboarding / Setup</option>
                  <option value="addon">Add-on</option>
                  <option value="adjustment">Adjustment</option>
                </Select>
              </FormField>
              <FormField label="Due date">
                <Input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Tax %">
                  <Input type="number" min={0} max={100} value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} />
                </FormField>
                <FormField label="Discount">
                  <Input type="number" min={0} value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} />
                </FormField>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-line p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink">Line items</span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setItems([...items, { description: '', quantity: 1, unit_price: 0 }])}
                >
                  <Plus className="h-3.5 w-3.5" /> Add item
                </Button>
              </div>
              {items.map((item, idx) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-[1fr_90px_120px_auto]">
                  <Input
                    placeholder="Description"
                    value={item.description}
                    onChange={(e) => setItems(items.map((it, i) => (i === idx ? { ...it, description: e.target.value } : it)))}
                  />
                  <Input
                    type="number"
                    min={0.01}
                    step="0.01"
                    value={item.quantity}
                    onChange={(e) => setItems(items.map((it, i) => (i === idx ? { ...it, quantity: Number(e.target.value) || 1 } : it)))}
                  />
                  <Input
                    type="number"
                    step="0.01"
                    value={item.unit_price}
                    onChange={(e) => setItems(items.map((it, i) => (i === idx ? { ...it, unit_price: Number(e.target.value) || 0 } : it)))}
                  />
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={items.length <= 1}
                    onClick={() => setItems(items.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4 text-danger" />
                  </Button>
                </div>
              ))}
            </div>

            <FormField label="Notes">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional invoice notes" />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button
              onClick={() => createMutation.mutate()}
              loading={createMutation.isPending}
              disabled={!tenantId || items.every((i) => !i.description.trim())}
            >
              Issue invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(offlineTarget)} onOpenChange={(open) => !open && setOfflineTarget(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Record offline payment</DialogTitle>
            <DialogDescription>Invoice {offlineTarget?.number} · Balance due: {offlineTarget ? formatCurrency(offlineTarget.balance_due, offlineTarget.currency) : ''}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <FormField label="Amount received" required>
              <Input type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </FormField>
            <FormField label="Payment method" required>
              <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                <option value="bank_transfer">Bank transfer</option>
                <option value="cash">Cash</option>
                <option value="fonepay">Fonepay</option>
                <option value="khalti">Khalti</option>
                <option value="other">Other</option>
              </Select>
            </FormField>
            <FormField label="Bank / reference number">
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="e.g. TXN-984312" />
            </FormField>
            <FormField label="Notes">
              <Textarea value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="Verification notes" />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOfflineTarget(null)}>Cancel</Button>
            <Button onClick={() => offlineMutation.mutate()} loading={offlineMutation.isPending} disabled={!payAmount || Number(payAmount) <= 0}>
              Confirm payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Cancel invoice {cancelTarget?.number}?</DialogTitle>
            <DialogDescription>Cancelled invoices cannot accept payments. Provide an audit reason.</DialogDescription>
          </DialogHeader>
          <FormField label="Cancellation reason" required>
            <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Why is this invoice being cancelled?" />
          </FormField>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>Keep invoice</Button>
            <Button variant="danger" onClick={() => cancelMutation.mutate()} loading={cancelMutation.isPending} disabled={!cancelReason.trim()}>
              Cancel invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
