import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Activity,
  BadgeDollarSign,
  Ban,
  CalendarClock,
  CreditCard,
  FlaskConical,
  RefreshCw,
  Store,
} from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { PageHeader } from '@/components/ui/page-header'
import { StatCard } from '@/components/ui/stat-card'
import { CardSkeleton, StatSkeleton } from '@/components/ui/skeleton'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency, formatDate, timeAgo } from '@/lib/utils'
import { platformApi } from '../api'
import type { PlatformRenewal, PlanDistributionDatum, SeriesPoint } from '../types'
import { AreaTrendChart, DonutChart } from '../components/charts'

function seriesValue(point: SeriesPoint): number {
  return Number(point.revenue ?? point.amount ?? point.value ?? 0)
}

function seriesLabel(point: SeriesPoint): string {
  return point.label ?? point.month ?? point.period ?? point.date ?? ''
}

function distributionLabel(item: PlanDistributionDatum): string {
  return item.plan ?? item.name ?? item.label ?? 'Unassigned'
}

function distributionValue(item: PlanDistributionDatum): number {
  return Number(item.count ?? item.value ?? item.subscribers ?? 0)
}

export default function PlatformDashboardPage() {
  const queryClient = useQueryClient()
  const [renewTarget, setRenewTarget] = useState<PlatformRenewal | null>(null)

  const dashboard = useQuery({
    queryKey: ['platform', 'dashboard'],
    queryFn: platformApi.dashboard,
  })

  const renew = useMutation({
    mutationFn: (id: number) => platformApi.renewSubscription(id),
    onSuccess: () => {
      toast.success('Subscription renewed')
      setRenewTarget(null)
      queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions'] })
      queryClient.invalidateQueries({ queryKey: ['platform', 'payments'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  if (dashboard.isLoading) {
    return (
      <div className="page-container space-y-6">
        <PageHeader eyebrow="Super Admin" title="Platform overview" description="Loading platform metrics…" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <StatSkeleton key={index} />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <CardSkeleton className="lg:col-span-2" />
          <CardSkeleton />
        </div>
      </div>
    )
  }

  if (dashboard.isError || !dashboard.data) {
    return (
      <div className="page-container">
        <PageHeader eyebrow="Super Admin" title="Platform overview" />
        <Card>
          <ErrorState
            title="Could not load the platform dashboard"
            description={normalizeApiError(dashboard.error).message}
            onRetry={() => dashboard.refetch()}
          />
        </Card>
      </div>
    )
  }

  const data = dashboard.data
  const summary = data.summary
  const revenueData = (data.revenue_trend ?? []).map((point) => ({
    label: seriesLabel(point),
    value: seriesValue(point),
  }))
  const distribution = (data.plan_distribution ?? []).map((item) => ({
    name: distributionLabel(item),
    value: distributionValue(item),
    color: item.color,
  }))
  const categoryDistribution = (data.category_distribution ?? []).map((item) => ({
    name: item.name,
    value: item.count,
    color: item.color,
  }))
  const activities = data.recent_activities ?? []
  const renewals = data.renewals ?? []

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Super Admin"
        title="Platform overview"
        description="A live view of every business, subscription and rupee flowing through GOSIKA."
        actions={
          <>
            <Link to="/platform/analytics" className={buttonVariants({ variant: 'secondary', size: 'md' })}>
              View analytics
            </Link>
            <Link to="/platform/businesses" className={buttonVariants({ variant: 'primary', size: 'md' })}>
              <Store className="h-4 w-4" /> Businesses
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Total businesses"
          value={summary.total_restaurants ?? 0}
          change={summary.restaurants_change_percent ?? null}
          hint="on the platform"
          icon={<Store />}
          href="/platform/businesses"
        />
        <StatCard
          label="Active subscriptions"
          value={summary.active_subscriptions ?? 0}
          change={summary.subscriptions_change_percent ?? null}
          hint="paying accounts"
          icon={<CreditCard />}
          href="/platform/subscriptions"
        />
        <StatCard
          label="Trial accounts"
          value={summary.trial_accounts ?? 0}
          hint="in trial period"
          icon={<FlaskConical />}
          href="/platform/businesses?status=trial"
        />
        <StatCard
          label="Suspended accounts"
          value={summary.suspended_accounts ?? 0}
          hint="access restricted"
          icon={<Ban />}
          href="/platform/businesses?status=suspended"
        />
        <StatCard
          label="Monthly recurring revenue"
          value={formatCurrency(summary.monthly_recurring_revenue ?? 0, 'NPR', { compact: true, decimals: 0 })}
          change={summary.revenue_change_percent ?? null}
          hint="this month"
          icon={<RefreshCw />}
          href="/platform/analytics"
          tone="accent"
        />
        <StatCard
          label="Total revenue"
          value={formatCurrency(summary.total_revenue ?? 0, 'NPR', { compact: true, decimals: 0 })}
          hint="lifetime collected"
          icon={<BadgeDollarSign />}
          href="/platform/payments"
          tone="accent"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Revenue trend</CardTitle>
              <CardDescription>Subscription revenue recorded across recent periods.</CardDescription>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#177245]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#177245]" /> Live
            </span>
          </CardHeader>
          <CardContent>
            {revenueData.length === 0 ? (
              <EmptyState
                icon={<BadgeDollarSign />}
                title="No revenue recorded yet"
                description="Revenue will appear here as business subscriptions are billed."
              />
            ) : (
              <AreaTrendChart data={revenueData} height={288} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Plan distribution</CardTitle>
              <CardDescription>Active subscriptions by plan.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <DonutChart data={distribution} height={288} />
          </CardContent>
        </Card>
      </div>

      {categoryDistribution.length > 0 ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Businesses by industry category</CardTitle>
              <CardDescription>Distribution of registered workspaces across all supported categories.</CardDescription>
            </div>
            <Link to="/platform/business-categories" className="text-xs font-semibold text-forest hover:underline">
              Manage categories
            </Link>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2 md:items-center">
            <DonutChart data={categoryDistribution} height={220} />
            <div className="grid gap-2 sm:grid-cols-2">
              {categoryDistribution.map((item) => (
                <Link
                  key={item.name}
                  to="/platform/businesses"
                  className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2 text-xs hover:border-forest/40"
                >
                  <span className="flex items-center gap-2 font-medium text-ink">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.name}
                  </span>
                  <span className="font-semibold tabular-nums text-ink">{item.value}</span>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent platform activity</CardTitle>
              <CardDescription>The latest changes made by your team.</CardDescription>
            </div>
            <Link to="/platform/audit-logs" className="text-xs font-semibold text-forest hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {activities.length === 0 ? (
              <EmptyState
                icon={<Activity />}
                title="No activity yet"
                description="Platform actions will be recorded here as your team works."
              />
            ) : (
              <ul className="divide-y divide-line">
                {activities.slice(0, 6).map((item) => (
                  <li key={item.id} className="flex items-start gap-3 px-5 py-3.5">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-soft text-forest">
                      <Activity className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] leading-snug text-ink">
                        {item.description ?? item.action ?? item.type ?? 'Platform activity'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {item.user_name ?? item.actor ?? 'System'} · {timeAgo(item.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Upcoming renewals</CardTitle>
              <CardDescription>Subscriptions ending soon and ready to renew.</CardDescription>
            </div>
            <Link to="/platform/subscriptions" className="text-xs font-semibold text-forest hover:underline">
              All subscriptions
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {renewals.length === 0 ? (
              <EmptyState
                icon={<CalendarClock />}
                title="No renewals due"
                description="Subscriptions approaching their renewal date will be listed here."
              />
            ) : (
              <ul className="divide-y divide-line">
                {renewals.slice(0, 6).map((item) => {
                  const tenantName = item.tenant?.name ?? item.restaurant_name ?? item.tenant_name ?? 'Business'
                  const planName = item.plan?.name ?? item.plan_name ?? 'Subscription'
                  const subscriptionId = item.subscription_id ?? item.id
                  return (
                    <li key={item.id} className="flex items-center gap-3 px-5 py-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-ink">{tenantName}</p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {planName} · ends {formatDate(item.ends_at)}
                        </p>
                      </div>
                      <span className="hidden text-xs font-medium text-ink sm:block">
                        {formatCurrency(item.amount ?? 0, item.currency ?? 'NPR', { decimals: 0 })}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setRenewTarget(item)}
                        loading={renew.isPending && renew.variables === subscriptionId}
                      >
                        Renew
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(renewTarget)}
        onOpenChange={(open) => {
          if (!open) setRenewTarget(null)
        }}
        title="Renew subscription?"
        description={
          renewTarget
            ? `This will extend the subscription for ${
                renewTarget.tenant?.name ?? renewTarget.restaurant_name ?? renewTarget.tenant_name ?? 'this business'
              } and raise a renewal invoice.`
            : undefined
        }
        confirmLabel="Renew subscription"
        variant="primary"
        loading={renew.isPending}
        onConfirm={() => {
          if (renewTarget) renew.mutate(renewTarget.subscription_id ?? renewTarget.id)
        }}
      />
    </div>
  )
}
