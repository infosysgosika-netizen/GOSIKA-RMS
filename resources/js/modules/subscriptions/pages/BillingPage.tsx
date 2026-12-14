import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Check,
  CreditCard,
  Download,
  Eye,
  FileText,
  History,
  Printer,
  ReceiptText,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { UsageLimitsBar } from '@/components/billing'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  ErrorState,
  PageHeader,
  StatusBadge,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { submitEpayForm } from '@/lib/esewa'
import { PERMISSIONS } from '@/lib/permissions'
import { formatCurrency, formatDate, titleCase } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import type { SubscriptionPlan } from '@/types'
import { billingApi } from '../api'
import { ChangePlanDialog } from '../components/ChangePlanDialog'
import type { BillingInvoice } from '../types'

function featureLabel(feature: SubscriptionPlan['features'][number]) {
  if (typeof feature === 'string') return feature
  if (feature.limit_type === 'boolean') return feature.label
  if (feature.limit_type === 'unlimited' || feature.limit_value == null) return `${feature.label}: Unlimited`
  return `${feature.label}: ${feature.limit_value}`
}

const DAY_MS = 1000 * 60 * 60 * 24

export default function BillingPage() {
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SUBSCRIPTION_MANAGE))
  const tenantCurrency = useAuthStore((s) => s.user?.tenant?.currency)
  const [nowMs] = useState(() => Date.now())

  const [changeOpen, setChangeOpen] = useState(false)
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null)
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly')
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const query = useQuery({ queryKey: ['billing'], queryFn: billingApi.get })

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

  const data = query.data
  const subscription = data?.subscription
  const plans = data?.plans ?? []
  const invoices = data?.invoices ?? []
  const usage = data?.usage
  const scheduledChange = data?.scheduled_change
  const currency = subscription?.currency || tenantCurrency || 'NPR'

  const cycleMetrics = useMemo(() => {
    const startsAt = subscription?.starts_at
    const endsAt = subscription?.ends_at
    if (!startsAt || !endsAt) {
      return { remainingDays: null as number | null, progressPercent: 0 }
    }
    const startMs = new Date(startsAt).getTime()
    const endMs = new Date(endsAt).getTime()
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return { remainingDays: null as number | null, progressPercent: 0 }
    }
    const totalMs = endMs - startMs
    const elapsedMs = Math.min(totalMs, Math.max(0, nowMs - startMs))
    const remainingDays = Math.max(0, Math.ceil((endMs - nowMs) / DAY_MS))
    const progressPercent = Math.min(100, Math.max(0, Math.round((elapsedMs / totalMs) * 100)))
    return { remainingDays, progressPercent }
  }, [subscription, nowMs])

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

  const openChangePlan = (planId?: number | null) => {
    setSelectedPlanId(planId ?? subscription?.plan?.id ?? null)
    setChangeOpen(true)
  }

  const invoiceColumns: Column<BillingInvoice>[] = [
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
          {formatCurrency(row.amount, row.currency || currency)}
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'issued',
      header: 'Issued',
      cell: (row) => <span className="text-muted">{formatDate(row.issued_at || row.due_at)}</span>,
      hideBelow: 'md',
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

  const quickNavLinks = [
    { to: '/app/billing/invoices', label: 'All Invoices', icon: FileText },
    { to: '/app/billing/payments', label: 'Payment History', icon: Wallet },
    { to: '/app/billing/history', label: 'Plan History', icon: History },
    { to: '/app/billing/profile', label: 'Billing Profile', icon: UserCog },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Billing & Subscription"
        description="Manage your plan, monitor usage limits, and review invoice history."
        actions={
          canManage ? (
            <Button onClick={() => openChangePlan(null)}>
              <CreditCard className="h-4 w-4" /> Change plan
            </Button>
          ) : undefined
        }
      />

      {/* Quick Navigation Bar */}
      <div className="flex flex-wrap gap-2">
        {quickNavLinks.map((item) => {
          const Icon = item.icon
          return (
            <Link key={item.to} to={item.to}>
              <Button variant="outline" size="sm">
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Button>
            </Link>
          )
        })}
      </div>

      {query.isError ? (
        <ErrorState
          title="Could not load billing"
          description={
            query.error instanceof Error ? query.error.message : 'Unable to load billing information.'
          }
          onRetry={() => query.refetch()}
        />
      ) : (
        <>
          {/* Scheduled Downgrade Banner */}
          {scheduledChange ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F0DCB8] bg-[#FCF3E3] px-4 py-3 text-sm text-[#966213]">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">
                    Scheduled plan change:{' '}
                    {scheduledChange.plan?.name || scheduledChange.plan_name || 'New plan'} (
                    {titleCase(scheduledChange.billing_cycle || 'monthly')})
                  </p>
                  <p className="text-xs">
                    {scheduledChange.effective_at
                      ? `Takes effect on ${formatDate(scheduledChange.effective_at)}.`
                      : 'Scheduled for the end of your current billing period.'}
                    {scheduledChange.reason ? ` ${scheduledChange.reason}` : ''}
                  </p>
                </div>
              </div>
              <Link to="/app/billing/history">
                <Button size="sm" variant="outline">
                  View details
                </Button>
              </Link>
            </div>
          ) : null}

          {/* Subscription Overview & Usage Limits */}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Current subscription</CardTitle>
                  <CardDescription>Your active plan, cycle progress, and renewal details.</CardDescription>
                </div>
                {subscription ? (
                  <StatusBadge status={subscription.status} />
                ) : (
                  <Badge variant="neutral">No subscription</Badge>
                )}
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-xs text-muted">Plan</p>
                    <p className="mt-1 text-base font-semibold text-ink">
                      {subscription?.plan?.name ?? '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Billing cycle</p>
                    <p className="mt-1 font-medium text-ink capitalize">
                      {subscription?.billing_cycle ?? '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Amount</p>
                    <p className="mt-1 font-medium tabular-nums text-ink">
                      {subscription ? formatCurrency(subscription.amount, currency) : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Remaining</p>
                    <p className="mt-1 font-medium text-ink">
                      {cycleMetrics.remainingDays !== null
                        ? `${cycleMetrics.remainingDays} day${cycleMetrics.remainingDays === 1 ? '' : 's'}`
                        : '—'}
                    </p>
                  </div>
                </div>

                {subscription?.starts_at && subscription?.ends_at ? (
                  <div className="space-y-2 rounded-lg border border-line bg-canvas/40 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                        <CalendarClock className="h-3.5 w-3.5 text-muted" />
                        {formatDate(subscription.starts_at)} – {formatDate(subscription.ends_at)}
                      </span>
                      <span className="font-semibold tabular-nums text-muted">
                        {cycleMetrics.progressPercent}% elapsed
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface ring-1 ring-inset ring-line">
                      <div
                        className="h-full rounded-full bg-forest transition-all duration-300"
                        style={{ width: `${cycleMetrics.progressPercent}%` }}
                      />
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Plan usage</CardTitle>
                  <CardDescription>Current consumption against your plan limits.</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <UsageLimitsBar
                  label="Branches"
                  used={usage?.branches_used ?? 0}
                  limit={usage?.branches_limit}
                  icon={<Building2 className="h-4 w-4" />}
                />
                <UsageLimitsBar
                  label="Staff members"
                  used={usage?.staff_used ?? 0}
                  limit={usage?.staff_limit}
                  icon={<Users className="h-4 w-4" />}
                />
              </CardContent>
            </Card>
          </div>

          {/* Available Plans */}
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-ink">Available plans</h2>
                <p className="text-sm text-muted">
                  Compare plans and choose the right fit for your restaurant.
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-line bg-surface p-1">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    billingCycle === 'monthly'
                      ? 'bg-forest text-white'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    billingCycle === 'annual'
                      ? 'bg-forest text-white'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Yearly
                </button>
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              {plans.map((plan) => {
                const isCurrentPlan =
                  subscription?.plan?.id === plan.id &&
                  subscription?.billing_cycle === billingCycle
                const isSamePlanDifferentCycle =
                  subscription?.plan?.id === plan.id &&
                  subscription?.billing_cycle !== billingCycle
                const displayedPrice =
                  billingCycle === 'annual' ? plan.annual_price : plan.monthly_price
                const yearlySavings = Math.max(0, plan.monthly_price * 12 - plan.annual_price)

                return (
                  <Card
                    key={plan.id}
                    className={
                      subscription?.plan?.id === plan.id
                        ? 'border-forest/30 ring-1 ring-forest/20'
                        : ''
                    }
                  >
                    <CardHeader>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle>{plan.name}</CardTitle>
                          {subscription?.plan?.id === plan.id ? (
                            <Badge variant="success">Current</Badge>
                          ) : null}
                          {billingCycle === 'annual' && yearlySavings > 0 ? (
                            <Badge variant="lime">
                              Save {formatCurrency(yearlySavings, currency)}/yr
                            </Badge>
                          ) : null}
                        </div>
                        <CardDescription>{plan.description || 'Subscription plan'}</CardDescription>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <p className="text-2xl font-semibold tabular-nums text-ink">
                          {formatCurrency(displayedPrice, currency)}
                          <span className="text-sm font-normal text-muted">
                            {' '}
                            / {billingCycle === 'annual' ? 'year' : 'month'}
                          </span>
                        </p>
                        <p className="text-xs text-muted">
                          {billingCycle === 'annual'
                            ? `${formatCurrency(plan.monthly_price, currency)} / month billed monthly`
                            : `${formatCurrency(plan.annual_price, currency)} / year billed annually`}
                        </p>
                      </div>

                      <div className="space-y-2 text-sm">
                        <div className="flex items-center gap-2 text-muted">
                          <Check className="h-4 w-4 text-forest" />{' '}
                          {plan.max_branches == null
                            ? 'Unlimited branches'
                            : `${plan.max_branches} branches`}
                        </div>
                        <div className="flex items-center gap-2 text-muted">
                          <Check className="h-4 w-4 text-forest" />{' '}
                          {plan.max_staff == null ? 'Unlimited staff' : `${plan.max_staff} staff`}
                        </div>
                        {(plan.features || []).slice(0, 6).map((feature, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-muted">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
                            <span>{featureLabel(feature)}</span>
                          </div>
                        ))}
                      </div>

                      {canManage ? (
                        <Button
                          variant={isCurrentPlan ? 'secondary' : 'primary'}
                          className="w-full"
                          onClick={() => openChangePlan(plan.id)}
                          disabled={isCurrentPlan}
                        >
                          {isCurrentPlan
                            ? 'Current plan'
                            : isSamePlanDifferentCycle
                              ? `Switch to ${billingCycle}`
                              : 'Choose plan'}
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>
                )
              })}
              {!query.isLoading && plans.length === 0 ? (
                <Card>
                  <CardContent>
                    <p className="text-sm text-muted">No plans available.</p>
                  </CardContent>
                </Card>
              ) : null}
            </div>
          </div>

          {/* Recent Invoices */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent invoices</CardTitle>
                <CardDescription>
                  Latest invoices and payment records for this subscription.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Link to="/app/billing/invoices">
                  <Button size="sm" variant="outline">
                    <ReceiptText className="h-3.5 w-3.5" /> View all invoices
                  </Button>
                </Link>
              </div>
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

      <ChangePlanDialog
        open={changeOpen}
        onOpenChange={setChangeOpen}
        plans={plans}
        currentPlanId={subscription?.plan?.id}
        currency={currency}
        initialPlanId={selectedPlanId}
        initialCycle={billingCycle}
      />
    </div>
  )
}
