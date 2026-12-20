import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  BadgeDollarSign,
  BarChart3,
  CheckCircle2,
  Clock,
  CreditCard,
  FileSpreadsheet,
  ReceiptText,
  Settings,
  TrendingUp,
  XCircle,
} from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { CardSkeleton, StatSkeleton } from '@/components/ui/skeleton'
import { StatCard } from '@/components/ui/stat-card'
import { ErrorState } from '@/components/ui/states'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency, titleCase } from '@/lib/utils'
import { platformApi } from '../api'
import { BusinessCategorySelect } from '../components/BusinessCategorySelect'
import { AreaTrendChart, BarTrendChart, DonutChart } from '../components/charts'

const PAYMENT_METHODS = ['cash', 'card', 'esewa', 'khalti', 'fonepay', 'bank_transfer', 'other']
const INVOICE_STATUSES = ['unpaid', 'open', 'partially_paid', 'overdue', 'paid', 'cancelled', 'refunded', 'draft']
const PAYMENT_STATUSES = ['pending', 'initiated', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded']

export default function PlatformBillingDashboardPage() {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [planId, setPlanId] = useState('')
  const [tenantId, setTenantId] = useState('')
  const [businessType, setBusinessType] = useState('')
  const [method, setMethod] = useState('')
  const [invoiceStatus, setInvoiceStatus] = useState('')
  const [paymentStatus, setPaymentStatus] = useState('')

  const filterParams = {
    from: from || undefined,
    to: to || undefined,
    plan_id: planId || undefined,
    tenant_id: tenantId || undefined,
    business_type: businessType || undefined,
    method: method || undefined,
    invoice_status: invoiceStatus || undefined,
    payment_status: paymentStatus || undefined,
  }

  const plans = useQuery({
    queryKey: ['platform', 'plans'],
    queryFn: platformApi.listPlans,
  })

  const restaurants = useQuery({
    queryKey: ['platform', 'restaurants', 'select-list'],
    queryFn: () => platformApi.listRestaurants({ per_page: 100 }),
  })

  const dashboard = useQuery({
    queryKey: ['platform', 'billing', 'dashboard', filterParams],
    queryFn: () => platformApi.billingDashboard(filterParams),
  })

  const invoiceCounts = useQuery({
    queryKey: ['platform', 'billing', 'invoice-counts', { from, to, tenantId, invoiceStatus }],
    queryFn: async () => {
      const base = {
        per_page: 1,
        from: from || undefined,
        to: to || undefined,
        tenant_id: tenantId || undefined,
      }
      const [all, paid, unpaid, overdue] = await Promise.all([
        platformApi.listInvoices({ ...base, status: invoiceStatus || undefined }),
        platformApi.listInvoices({ ...base, status: 'paid' }),
        platformApi.listInvoices({ ...base, status: 'unpaid' }),
        platformApi.listInvoices({ ...base, status: 'overdue' }),
      ])
      return {
        total: all.meta?.total ?? 0,
        paid: paid.meta?.total ?? 0,
        unpaid: unpaid.meta?.total ?? 0,
        overdue: overdue.meta?.total ?? 0,
      }
    },
  })

  const hasFilters = Boolean(from || to || planId || tenantId || businessType || method || invoiceStatus || paymentStatus)

  const clearFilters = () => {
    setFrom('')
    setTo('')
    setPlanId('')
    setTenantId('')
    setBusinessType('')
    setMethod('')
    setInvoiceStatus('')
    setPaymentStatus('')
  }

  const metrics = dashboard.data?.metrics
  const charts = dashboard.data?.charts
  const currency = metrics?.currency ?? 'NPR'

  const revenueMonthData = (charts?.revenue_by_month ?? []).map((pt) => ({
    label: pt.month,
    value: Number(pt.revenue ?? 0),
  }))

  const revenuePlanData = (charts?.revenue_by_plan ?? []).map((pt) => ({
    label: pt.plan,
    value: Number(pt.revenue ?? 0),
  }))

  const subsOverTimeData = (charts?.subscriptions_over_time ?? []).map((pt) => ({
    label: pt.month,
    value: Number(pt.count ?? 0),
  }))

  const paymentStatusDonut = (charts?.payment_status_breakdown ?? []).map((row) => ({
    name: titleCase(row.status),
    value: Number(row.count ?? 0),
  }))

  const movementData = charts
    ? [
        { label: 'New', value: Number(charts.renewals_vs_new?.new ?? 0) },
        { label: 'Renewals', value: Number(charts.renewals_vs_new?.renewals ?? 0) },
        { label: 'Upgrades', value: Number(charts.upgrades_vs_downgrades?.upgrades ?? 0) },
        { label: 'Downgrades', value: Number(charts.upgrades_vs_downgrades?.downgrades ?? 0) },
      ]
    : []

  const totalInvoices = metrics?.total_invoices ?? invoiceCounts.data?.total ?? 0
  const paidInvoices = metrics?.paid_invoices ?? invoiceCounts.data?.paid ?? 0
  const unpaidInvoices = metrics?.unpaid_invoices ?? invoiceCounts.data?.unpaid ?? 0
  const overdueInvoices = metrics?.overdue_invoices ?? invoiceCounts.data?.overdue ?? 0

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Platform Billing"
        title="Billing dashboard"
        description="Monitor SaaS revenue, collections, outstanding invoices, and subscription lifecycle trends."
        actions={
          <>
            <Link to="/platform/invoices" className={buttonVariants({ variant: 'secondary', size: 'md' })}>
              <ReceiptText className="h-4 w-4" /> Invoices
            </Link>
            <Link to="/platform/billing/reports" className={buttonVariants({ variant: 'secondary', size: 'md' })}>
              <FileSpreadsheet className="h-4 w-4" /> Reports
            </Link>
            <Link to="/platform/settings/billing" className={buttonVariants({ variant: 'primary', size: 'md' })}>
              <Settings className="h-4 w-4" /> Billing settings
            </Link>
          </>
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
            <BusinessCategorySelect
              value={businessType}
              onChange={setBusinessType}
              className="w-full"
            />
            <Input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              aria-label="From date"
              title="From date"
            />
            <Input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              aria-label="To date"
              title="To date"
            />
            <Select value={planId} onChange={(e) => setPlanId(e.target.value)} aria-label="Filter by plan">
              <option value="">All plans</option>
              {(plans.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <Select
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              aria-label="Filter by business"
            >
              <option value="">All businesses</option>
              {(restaurants.data?.data ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
            <Select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Filter by method">
              <option value="">All methods</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {titleCase(m)}
                </option>
              ))}
            </Select>
            <Select
              value={invoiceStatus}
              onChange={(e) => setInvoiceStatus(e.target.value)}
              aria-label="Filter by invoice status"
            >
              <option value="">All invoice statuses</option>
              {INVOICE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {titleCase(s)}
                </option>
              ))}
            </Select>
            <div className="flex gap-2">
              <Select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value)}
                aria-label="Filter by payment status"
              >
                <option value="">All payment statuses</option>
                {PAYMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {titleCase(s)}
                  </option>
                ))}
              </Select>
              {hasFilters ? (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Clear
                </Button>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      {dashboard.isLoading ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <StatSkeleton key={idx} />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        </>
      ) : dashboard.isError || !dashboard.data ? (
        <Card>
          <ErrorState
            title="Could not load billing dashboard"
            description={normalizeApiError(dashboard.error).message}
            onRetry={() => dashboard.refetch()}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Total revenue"
              value={formatCurrency(metrics?.total_revenue ?? 0, currency, { compact: true, decimals: 0 })}
              hint="net collected"
              icon={<BadgeDollarSign />}
              tone="accent"
              href="/platform/payments"
            />
            <StatCard
              label="Monthly revenue"
              value={formatCurrency(metrics?.monthly_revenue ?? 0, currency, { compact: true, decimals: 0 })}
              hint="this calendar month"
              icon={<TrendingUp />}
            />
            <StatCard
              label="Outstanding balance"
              value={formatCurrency(metrics?.outstanding_amount ?? 0, currency, { compact: true, decimals: 0 })}
              hint="unpaid & overdue invoices"
              icon={<Clock />}
              href="/platform/invoices"
            />
            <StatCard
              label="Active subscriptions"
              value={metrics?.active_subscriptions ?? 0}
              hint="active & trialing"
              icon={<CreditCard />}
              href="/platform/subscriptions"
            />
            <StatCard
              label="Past due & grace"
              value={metrics?.past_due_subscriptions ?? 0}
              hint="requires follow-up"
              icon={<AlertTriangle />}
              href="/platform/subscriptions"
            />
            <StatCard
              label="Failed payments"
              value={metrics?.failed_payments ?? 0}
              hint="failed gateway attempts"
              icon={<XCircle />}
              href="/platform/payments"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total invoices"
              value={totalInvoices}
              hint="matching date & tenant"
              icon={<ReceiptText />}
              href="/platform/invoices"
            />
            <StatCard
              label="Paid invoices"
              value={paidInvoices}
              hint="settled in full"
              icon={<CheckCircle2 />}
              href="/platform/invoices"
            />
            <StatCard
              label="Unpaid invoices"
              value={unpaidInvoices}
              hint="awaiting payment"
              icon={<Clock />}
              href="/platform/invoices"
            />
            <StatCard
              label="Overdue invoices"
              value={overdueInvoices}
              hint="past due date"
              icon={<AlertTriangle />}
              tone="accent"
              href="/platform/invoices"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <div>
                  <CardTitle>Revenue trend</CardTitle>
                  <CardDescription>Net collected revenue by month.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {revenueMonthData.length === 0 ? (
                  <div className="flex h-[280px] items-center justify-center text-sm text-muted">
                    No revenue recorded for the selected filters.
                  </div>
                ) : (
                  <AreaTrendChart data={revenueMonthData} height={280} valueLabel="Net revenue" />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Payment status mix</CardTitle>
                  <CardDescription>Transactions grouped by current status.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <DonutChart data={paymentStatusDonut} height={280} />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Revenue by plan</CardTitle>
                  <CardDescription>Collected revenue across subscription tiers.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {revenuePlanData.length === 0 ? (
                  <div className="flex h-[260px] items-center justify-center text-sm text-muted">
                    No plan revenue data yet.
                  </div>
                ) : (
                  <BarTrendChart data={revenuePlanData} height={260} color="#C91D24" valueLabel="Revenue" />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Subscriptions over time</CardTitle>
                  <CardDescription>New subscriptions started per month.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {subsOverTimeData.length === 0 ? (
                  <div className="flex h-[260px] items-center justify-center text-sm text-muted">
                    No subscription activity for the selected period.
                  </div>
                ) : (
                  <BarTrendChart
                    data={subsOverTimeData}
                    height={260}
                    color="#177245"
                    currency={false}
                    valueLabel="Subscriptions"
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-forest" /> Lifecycle events
                  </CardTitle>
                  <CardDescription>New signups, renewals, upgrades, and downgrades.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <BarTrendChart
                  data={movementData}
                  height={260}
                  color="#F97316"
                  currency={false}
                  valueLabel="Events"
                />
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
