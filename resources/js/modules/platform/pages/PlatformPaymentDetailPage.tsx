import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft, RefreshCw, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/ui/states'
import { StatusBadge } from '@/components/ui/status-badge'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency, formatDate, titleCase } from '@/lib/utils'
import { platformApi } from '../api'
import { InfoRow } from '../components/primitives'
import { RefundPaymentDialog } from '../components/RefundPaymentDialog'

export default function PlatformPaymentDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const [refundOpen, setRefundOpen] = useState(false)

  const detail = useQuery({
    queryKey: ['platform', 'payments', 'detail', id],
    queryFn: () => platformApi.getPayment(id as string),
    enabled: Boolean(id),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['platform', 'payments'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'invoices'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'billing'] })
  }

  const verifyGateway = useMutation({
    mutationFn: () => platformApi.verifyGatewayPayment(id as string),
    onSuccess: () => {
      toast.success('Payment verified with gateway')
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const refund = useMutation({
    mutationFn: ({ amount, reason }: { amount: number; reason: string }) =>
      platformApi.refundPayment(id as string, { amount, reason }),
    onSuccess: () => {
      toast.success('Refund recorded')
      setRefundOpen(false)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  if (detail.isLoading) {
    return (
      <div className="page-container space-y-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }

  if (detail.isError || !detail.data) {
    return (
      <div className="page-container space-y-4">
        <Link to="/platform/payments" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to payments
        </Link>
        <Card>
          <ErrorState
            title="Could not load payment"
            description={normalizeApiError(detail.error).message}
            onRetry={() => detail.refetch()}
          />
        </Card>
      </div>
    )
  }

  const { payment, invoice, gateway_transaction, audit_logs } = detail.data

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/platform/payments" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to payments
        </Link>

        <div className="flex flex-wrap gap-2">
          {payment.status === 'pending' && (payment.method === 'esewa' || payment.gateway === 'esewa') ? (
            <Button variant="secondary" onClick={() => verifyGateway.mutate()} loading={verifyGateway.isPending}>
              <RefreshCw className="h-4 w-4" /> Verify with eSewa
            </Button>
          ) : null}
          {payment.status === 'paid' ? (
            <Button variant="danger" onClick={() => setRefundOpen(true)}>
              <RotateCcw className="h-4 w-4" /> Refund
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Payment {payment.reference}</CardTitle>
              <CardDescription>{payment.tenant?.name ?? 'Restaurant'}</CardDescription>
            </div>
            <StatusBadge status={payment.status} />
          </CardHeader>
          <CardContent className="divide-y divide-line">
            <InfoRow label="Amount" value={formatCurrency(payment.amount, payment.currency)} />
            <InfoRow label="Refunded" value={formatCurrency(payment.refunded_amount ?? 0, payment.currency)} />
            <InfoRow label="Method" value={titleCase(payment.method)} />
            <InfoRow label="Gateway" value={payment.gateway ?? '—'} />
            <InfoRow label="Transaction UUID" value={<span className="font-mono text-xs">{payment.transaction_uuid ?? '—'}</span>} />
            <InfoRow label="Gateway reference" value={<span className="font-mono text-xs">{payment.gateway_reference ?? '—'}</span>} />
            <InfoRow label="Paid at" value={formatDate(payment.paid_at)} />
            <InfoRow label="Failure reason" value={payment.failure_reason ?? '—'} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Associated invoice & gateway</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-line">
            <InfoRow
              label="Invoice"
              value={
                invoice ? (
                  <Link to={`/platform/invoices/${invoice.id}`} className="font-mono text-xs font-semibold text-forest hover:underline">
                    {invoice.number}
                  </Link>
                ) : (
                  '—'
                )
              }
            />
            <InfoRow label="Invoice status" value={invoice ? <StatusBadge status={invoice.status} /> : '—'} />
            <InfoRow label="Expected amount" value={gateway_transaction ? formatCurrency(gateway_transaction.expected_amount, payment.currency) : '—'} />
            <InfoRow label="Verified at" value={formatDate(gateway_transaction?.verified_at)} />
            <InfoRow label="Gateway flow" value={gateway_transaction?.gateway_flow ?? '—'} />
          </CardContent>
        </Card>
      </div>

      {gateway_transaction?.gateway_response ? (
        <Card>
          <CardHeader>
            <CardTitle>Gateway response</CardTitle>
            <CardDescription>Sanitized server-side verification response from eSewa.</CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-lg border border-line bg-[#FAFBF8] p-4 text-xs text-ink">
              {JSON.stringify(gateway_transaction.gateway_response, null, 2)}
            </pre>
          </CardContent>
        </Card>
      ) : null}

      {(audit_logs ?? []).length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Audit trail</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y divide-line">
              {(audit_logs ?? []).map((log) => (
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

      <RefundPaymentDialog
        open={refundOpen}
        onOpenChange={setRefundOpen}
        payment={payment as unknown as import('@/types').PlatformPayment}
        onSubmit={async ({ amount, reason }) => {
          await refund.mutateAsync({ amount, reason })
        }}
      />
    </div>
  )
}
