import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, Clock, CreditCard, Download, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { PrintableInvoiceDocument } from '@/components/billing'
import { Button, ErrorState, PageHeader, Skeleton } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { submitEpayForm } from '@/lib/esewa'
import { PERMISSIONS } from '@/lib/permissions'
import { useAuthStore } from '@/stores/auth-store'
import { toPrintableInvoiceDetail } from '@/modules/platform/components/invoiceAdapter'
import { billingApi } from '../api'

const PAYABLE_STATUSES = new Set(['unpaid', 'open', 'overdue', 'partially_paid', 'pending', 'past_due'])
const PENDING_PAYMENT_STATUSES = new Set(['pending', 'initiated', 'processing'])

export default function BillingInvoiceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const autoPrintTriggered = useRef(false)

  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SUBSCRIPTION_MANAGE))
  const [downloading, setDownloading] = useState(false)

  const query = useQuery({
    queryKey: ['billing', 'invoices', id],
    queryFn: async () => toPrintableInvoiceDetail(await billingApi.getInvoice(id!)),
    enabled: Boolean(id),
  })

  const payMutation = useMutation({
    mutationFn: () => billingApi.payInvoice(id!),
    onSuccess: (result) => {
      if (!result.payment) {
        toast.error('Online payment is not available for this invoice.')
        return
      }
      submitEpayForm(result.payment.form_url, result.payment.fields)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  useEffect(() => {
    if (searchParams.get('print') === '1' && query.data && !autoPrintTriggered.current) {
      autoPrintTriggered.current = true
      const timer = setTimeout(() => window.print(), 250)
      return () => clearTimeout(timer)
    }
  }, [searchParams, query.data])

  const invoice = query.data
  const effectiveStatus = (invoice?.payment_status || invoice?.status || '').toLowerCase()
  const isPayable = Boolean(invoice && PAYABLE_STATUSES.has(effectiveStatus) && invoice.balance_due > 0)
  const hasPendingPayment = Boolean(
    invoice?.payments?.some((p) => PENDING_PAYMENT_STATUSES.has((p.status || '').toLowerCase())),
  )

  const handleDownloadPdf = async () => {
    if (!invoice) return
    setDownloading(true)
    try {
      await billingApi.downloadInvoicePdf(
        invoice.id,
        `${invoice.invoice_number || `invoice-${invoice.id}`}.pdf`,
      )
    } catch (error) {
      toast.error(normalizeApiError(error).message)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="page-container space-y-6">
      <div className="no-print">
        <PageHeader
          title={invoice ? `Invoice ${invoice.invoice_number}` : 'Invoice Detail'}
          description="Review itemized charges, payment transactions, and print or download your invoice."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/app/billing/invoices">
                <Button variant="outline">
                  <ArrowLeft className="h-4 w-4" /> Invoices
                </Button>
              </Link>
              {invoice ? (
                <>
                  <Button variant="outline" onClick={() => window.print()}>
                    <Printer className="h-4 w-4" /> Print
                  </Button>
                  <Button variant="outline" loading={downloading} onClick={handleDownloadPdf}>
                    <Download className="h-4 w-4" /> Download PDF
                  </Button>
                  {canManage && isPayable ? (
                    <Button loading={payMutation.isPending} onClick={() => payMutation.mutate()}>
                      <CreditCard className="h-4 w-4" /> Pay now
                    </Button>
                  ) : null}
                </>
              ) : null}
            </div>
          }
        />
      </div>

      {hasPendingPayment ? (
        <div className="no-print flex items-start gap-2.5 rounded-xl border border-[#CFE0F7] bg-[#EAF1FB] px-4 py-3 text-sm text-[#2563EB]">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Payment verification pending</p>
            <p className="text-xs">
              A payment transaction for this invoice is currently pending verification. Status will
              update automatically once confirmed.
            </p>
          </div>
        </div>
      ) : null}

      {query.isLoading ? (
        <div className="mx-auto max-w-[210mm] space-y-4 rounded-xl border border-line bg-surface p-8">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorState
          title="Could not load invoice"
          description={normalizeApiError(query.error).message}
          onRetry={() => query.refetch()}
        />
      ) : invoice ? (
        <PrintableInvoiceDocument invoice={invoice} />
      ) : null}
    </div>
  )
}
