import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft, Download, FileMinus2, Mail, Printer, Wallet, XCircle } from 'lucide-react'
import { PrintableInvoiceDocument } from '@/components/billing'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FormField } from '@/components/ui/form-field'
import { Input, Select, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/ui/states'
import { normalizeApiError } from '@/lib/api/client'
import { formatDate } from '@/lib/utils'
import { platformApi } from '../api'
import { toPrintableInvoiceDetail } from '../components/invoiceAdapter'

export default function PlatformInvoiceDetailPage() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const autoPrintTriggered = useRef(false)
  const queryClient = useQueryClient()
  const [offlineOpen, setOfflineOpen] = useState(false)
  const [creditOpen, setCreditOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)

  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState('bank_transfer')
  const [payRef, setPayRef] = useState('')
  const [payNotes, setPayNotes] = useState('')

  const [creditAmount, setCreditAmount] = useState('')
  const [creditReason, setCreditReason] = useState('')
  const [cancelReason, setCancelReason] = useState('')

  const detail = useQuery({
    queryKey: ['platform', 'invoices', 'detail', id],
    queryFn: async () => toPrintableInvoiceDetail(await platformApi.getInvoice(id as string)),
    enabled: Boolean(id),
  })

  useEffect(() => {
    if (searchParams.get('print') === '1' && detail.data && !autoPrintTriggered.current) {
      autoPrintTriggered.current = true
      const timer = setTimeout(() => window.print(), 250)
      return () => clearTimeout(timer)
    }
  }, [searchParams, detail.data])

  const openOfflinePayment = async () => {
    const result = await detail.refetch()
    const current = result.data
    setPayAmount(String(current?.balance_due || current?.total || 0))
    setOfflineOpen(true)
  }

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['platform', 'invoices'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'billing'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'payments'] })
  }

  const sendEmail = useMutation({
    mutationFn: () => platformApi.sendInvoiceEmail(id as string),
    onSuccess: (res) => toast.success(`Invoice email queued for ${res.recipient}`),
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const recordOffline = useMutation({
    mutationFn: () =>
      platformApi.recordOfflinePayment(id as string, {
        amount: Number(payAmount),
        method: payMethod,
        gateway_reference: payRef || undefined,
        notes: payNotes || undefined,
      }),
    onSuccess: () => {
      toast.success('Offline payment recorded')
      setOfflineOpen(false)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const issueCredit = useMutation({
    mutationFn: () =>
      platformApi.issueCreditNote(id as string, {
        amount: Number(creditAmount),
        reason: creditReason,
      }),
    onSuccess: () => {
      toast.success('Credit note issued')
      setCreditOpen(false)
      setCreditAmount('')
      setCreditReason('')
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const cancelInvoice = useMutation({
    mutationFn: () => platformApi.cancelInvoice(id as string, cancelReason),
    onSuccess: () => {
      toast.success('Invoice cancelled')
      setCancelOpen(false)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  if (detail.isLoading) {
    return (
      <div className="page-container space-y-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    )
  }

  if (detail.isError || !detail.data) {
    return (
      <div className="page-container space-y-4">
        <Link to="/platform/invoices" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to invoices
        </Link>
        <Card>
          <ErrorState
            title="Could not load invoice"
            description={normalizeApiError(detail.error).message}
            onRetry={() => detail.refetch()}
          />
        </Card>
      </div>
    )
  }

  const invoice = detail.data
  const canPay = !['paid', 'cancelled', 'refunded'].includes(invoice.status)

  return (
    <div className="page-container space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link to="/platform/invoices" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to invoices
        </Link>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print
          </Button>
          <Button variant="secondary" onClick={() => platformApi.downloadInvoicePdf(invoice.id, `invoice-${invoice.invoice_number}.pdf`)}>
            <Download className="h-4 w-4" /> Download PDF
          </Button>
          <Button variant="secondary" onClick={() => sendEmail.mutate()} loading={sendEmail.isPending}>
            <Mail className="h-4 w-4" /> Send email
          </Button>
          {canPay ? (
            <Button
              onClick={() => void openOfflinePayment()}
            >
              <Wallet className="h-4 w-4" /> Record payment
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => setCreditOpen(true)}>
            <FileMinus2 className="h-4 w-4" /> Credit note
          </Button>
          {canPay ? (
            <Button variant="danger" onClick={() => setCancelOpen(true)}>
              <XCircle className="h-4 w-4" /> Cancel
            </Button>
          ) : null}
        </div>
      </div>

      <PrintableInvoiceDocument invoice={invoice} />

      {(invoice.audit_logs ?? []).length > 0 ? (
        <Card className="no-print">
          <CardHeader>
            <CardTitle>Audit history</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y divide-line">
              {(invoice.audit_logs ?? []).map((log) => (
                <li key={log.id} className="flex items-center justify-between px-5 py-3 text-xs">
                  <div>
                    <span className="font-semibold text-ink">{log.description ?? log.action}</span>
                    <span className="ml-2 text-muted">by {log.actor ?? 'System'}</span>
                  </div>
                  <span className="text-muted">{formatDate(log.created_at)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Dialog open={offlineOpen} onOpenChange={setOfflineOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Record offline payment</DialogTitle>
            <DialogDescription>Invoice {invoice.invoice_number}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <FormField label="Amount received" required>
              <Input type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </FormField>
            <FormField label="Method" required>
              <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                <option value="bank_transfer">Bank transfer</option>
                <option value="cash">Cash</option>
                <option value="fonepay">Fonepay</option>
                <option value="khalti">Khalti</option>
                <option value="other">Other</option>
              </Select>
            </FormField>
            <FormField label="Reference number">
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
            </FormField>
            <FormField label="Notes">
              <Textarea value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOfflineOpen(false)}>Cancel</Button>
            <Button onClick={() => recordOffline.mutate()} loading={recordOffline.isPending}>Confirm payment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={creditOpen} onOpenChange={setCreditOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Issue credit note</DialogTitle>
            <DialogDescription>Create an audited adjustment record without altering original invoice totals.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <FormField label="Credit amount" required>
              <Input type="number" step="0.01" value={creditAmount} onChange={(e) => setCreditAmount(e.target.value)} />
            </FormField>
            <FormField label="Reason" required>
              <Textarea value={creditReason} onChange={(e) => setCreditReason(e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCreditOpen(false)}>Cancel</Button>
            <Button onClick={() => issueCredit.mutate()} loading={issueCredit.isPending} disabled={!creditAmount || !creditReason.trim()}>
              Issue credit note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Cancel invoice?</DialogTitle>
            <DialogDescription>Provide a reason for cancelling {invoice.invoice_number}.</DialogDescription>
          </DialogHeader>
          <FormField label="Reason" required>
            <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
          </FormField>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>Keep invoice</Button>
            <Button variant="danger" onClick={() => cancelInvoice.mutate()} loading={cancelInvoice.isPending} disabled={!cancelReason.trim()}>
              Cancel invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
