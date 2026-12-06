import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Building2, Check, CreditCard, Download, ReceiptText, Users } from 'lucide-react'
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, DataTable, ErrorState, PageHeader, StatCard, StatusBadge, type Column } from '@/components/ui'
import { useAuthStore } from '@/stores/auth-store'
import { toast } from 'sonner'
import { normalizeApiError } from '@/lib/api/client'
import { submitEpayForm } from '@/lib/esewa'
import { PERMISSIONS } from '@/lib/permissions'
import { formatCurrency, formatDate } from '@/lib/utils'
import type { SubscriptionPlan } from '@/types'
import { billingApi } from '../api'
import type { BillingInvoice } from '../types'
import { ChangePlanDialog } from '../components/ChangePlanDialog'

function featureLabel(feature: SubscriptionPlan['features'][number]) {
  if (typeof feature === 'string') return feature
  if (feature.limit_type === 'boolean') return feature.label
  if (feature.limit_type === 'unlimited' || feature.limit_value == null) return `${feature.label}: Unlimited`
  return `${feature.label}: ${feature.limit_value}`
}

export default function BillingPage() {
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SUBSCRIPTION_MANAGE))
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const [changeOpen, setChangeOpen] = useState(false)
  const query = useQuery({ queryKey: ['billing'], queryFn: billingApi.get })
  const payInvoice = useMutation({
    mutationFn: billingApi.payInvoice,
    onSuccess: (result) => {
      if (!result.payment) {
        toast.error('Online payment is not available for this invoice.')
        return
      }
      submitEpayForm(result.payment.form_url, result.payment.fields)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const data = query.data
  const subscription = data?.subscription
  const plans = data?.plans ?? []
  const invoices = data?.invoices ?? []
  const usage = data?.usage

  const usageCards = useMemo(() => [
    {
      label: 'Branches used',
      value: usage?.branches_limit == null ? `${usage?.branches_used ?? '—'}` : `${usage?.branches_used ?? 0} / ${usage.branches_limit}`,
      icon: <Building2 />,
    },
    {
      label: 'Staff used',
      value: usage?.staff_limit == null ? `${usage?.staff_used ?? '—'}` : `${usage?.staff_used ?? 0} / ${usage.staff_limit}`,
      icon: <Users />,
    },
  ], [usage])

  const invoiceColumns: Column<BillingInvoice>[] = [
    { key: 'invoice', header: 'Invoice', cell: (row) => <div><p className="font-medium text-ink">{row.invoice_number || row.reference || `#${row.id}`}</p><p className="text-xs text-muted">{row.period_start ? `${formatDate(row.period_start)} - ${formatDate(row.period_end)}` : ''}</p></div> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (row) => <span className="font-medium">{formatCurrency(row.amount, row.currency || currency)}</span> },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    { key: 'issued', header: 'Issued', cell: (row) => <span className="text-muted">{formatDate(row.issued_at || row.due_at)}</span>, hideBelow: 'md' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-3">
          {row.download_url ? (
            <a href={row.download_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-forest hover:underline">
              <Download className="h-4 w-4" /> Download
            </a>
          ) : null}
          {row.status !== 'paid' ? (
            <Button size="sm" variant="outline" loading={payInvoice.isPending} onClick={() => payInvoice.mutate(Number(row.id))}>
              <CreditCard className="h-3.5 w-3.5" /> Pay now
            </Button>
          ) : null}
        </div>
      ),
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Billing & Subscription"
        description="Manage your plan, monitor usage limits, and review invoice history."
        actions={canManage ? <Button onClick={() => setChangeOpen(true)}><CreditCard className="h-4 w-4" /> Change plan</Button> : undefined}
      />

      {query.isError ? (
        <ErrorState title="Could not load billing" description={query.error instanceof Error ? query.error.message : 'Unable to load billing information.'} onRetry={() => query.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Current subscription</CardTitle>
                  <CardDescription>Your active plan and renewal details.</CardDescription>
                </div>
                {subscription ? <StatusBadge status={subscription.status} /> : <Badge variant="neutral">No subscription</Badge>}
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div><p className="text-xs text-muted">Plan</p><p className="mt-1 text-lg font-semibold text-ink">{subscription?.plan?.name ?? '—'}</p></div>
                <div><p className="text-xs text-muted">Billing cycle</p><p className="mt-1 font-medium text-ink capitalize">{subscription?.billing_cycle ?? '—'}</p></div>
                <div><p className="text-xs text-muted">Renewal / ends at</p><p className="mt-1 font-medium text-ink">{subscription?.ends_at ? formatDate(subscription.ends_at) : '—'}</p></div>
                <div><p className="text-xs text-muted">Amount</p><p className="mt-1 font-medium text-ink">{subscription ? formatCurrency(subscription.amount, subscription.currency || currency) : '—'}</p></div>
              </CardContent>
            </Card>
            {usageCards.map((card) => <StatCard key={card.label} label={card.label} value={card.value} icon={card.icon} />)}
          </div>

          <div>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-ink">Available plans</h2>
                <p className="text-sm text-muted">Compare plans and choose the right fit for your restaurant.</p>
              </div>
            </div>
            <div className="grid gap-4 xl:grid-cols-3">
              {plans.map((plan) => {
                const current = subscription?.plan?.id === plan.id
                return (
                  <Card key={plan.id} className={current ? 'border-forest/30 ring-1 ring-forest/20' : ''}>
                    <CardHeader>
                      <div>
                        <div className="flex items-center gap-2">
                          <CardTitle>{plan.name}</CardTitle>
                          {current ? <Badge variant="success">Current</Badge> : null}
                        </div>
                        <CardDescription>{plan.description || 'Subscription plan'}</CardDescription>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <p className="text-2xl font-semibold text-ink">{formatCurrency(plan.monthly_price, currency)}<span className="text-sm font-normal text-muted"> / month</span></p>
                        <p className="text-xs text-muted">{formatCurrency(plan.annual_price, currency)} / year</p>
                      </div>
                      <div className="space-y-2 text-sm">
                        <div className="flex items-center gap-2 text-muted"><Check className="h-4 w-4 text-forest" /> {plan.max_branches == null ? 'Unlimited branches' : `${plan.max_branches} branches`}</div>
                        <div className="flex items-center gap-2 text-muted"><Check className="h-4 w-4 text-forest" /> {plan.max_staff == null ? 'Unlimited staff' : `${plan.max_staff} staff`}</div>
                        {(plan.features || []).slice(0, 6).map((feature, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-muted"><Check className="mt-0.5 h-4 w-4 shrink-0 text-forest" /><span>{featureLabel(feature)}</span></div>
                        ))}
                      </div>
                      {canManage ? (
                        <Button variant={current ? 'secondary' : 'primary'} className="w-full" onClick={() => setChangeOpen(true)} disabled={current}>
                          {current ? 'Current plan' : 'Choose plan'}
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>
                )
              })}
              {!query.isLoading && plans.length === 0 ? (
                <Card><CardContent><p className="text-sm text-muted">No plans available.</p></CardContent></Card>
              ) : null}
            </div>
          </div>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Invoice history</CardTitle>
                <CardDescription>Past invoices and payment records for this subscription.</CardDescription>
              </div>
              <ReceiptText className="h-5 w-5 text-muted" />
            </CardHeader>
            <CardContent className="p-0">
              <DataTable
                columns={invoiceColumns}
                data={invoices}
                loading={query.isLoading}
                rowKey={(row) => String(row.id)}
                emptyTitle="No invoices yet"
                emptyDescription="Invoices will appear here after billing activity."
              />
            </CardContent>
          </Card>
        </>
      )}

      <ChangePlanDialog open={changeOpen} onOpenChange={setChangeOpen} plans={plans} currentPlanId={subscription?.plan?.id} />
    </div>
  )
}
