import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BadgeDollarSign,
  Building2,
  Percent,
  Store,
  TrendingUp,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { DataTable, type Column } from '@/components/ui/data-table'
import { FormField } from '@/components/ui/form-field'
import { Input, Select } from '@/components/ui/input'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { CardSkeleton, StatSkeleton } from '@/components/ui/skeleton'
import { StatCard } from '@/components/ui/stat-card'
import { PageHeader } from '@/components/ui/page-header'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency, formatPercent, todayISO } from '@/lib/utils'
import { platformApi } from '../api'
import type { TopRestaurant } from '../types'
import { BusinessCategorySelect } from '../components/BusinessCategorySelect'
import { BarTrendChart, DonutChart, LineTrendChart } from '../components/charts'
import {
  distributionLabel,
  distributionValue,
  seriesCount,
  seriesLabel,
  seriesValue,
} from '../components/normalize'

function daysAgo(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString().slice(0, 10)
}

const PRESETS = [
  { value: '7', label: 'Last 7 days', days: 7 },
  { value: '30', label: 'Last 30 days', days: 30 },
  { value: '90', label: 'Last 90 days', days: 90 },
  { value: '365', label: 'Last 12 months', days: 365 },
]

export default function PlatformAnalyticsPage() {
  const [from, setFrom] = useState(daysAgo(30))
  const [to, setTo] = useState(todayISO())
  const [preset, setPreset] = useState('30')
  const [businessType, setBusinessType] = useState('')

  const analytics = useQuery({
    queryKey: ['platform', 'analytics', from, to, businessType || 'all'],
    queryFn: () =>
      platformApi.analytics({
        from,
        to,
        business_type: businessType || undefined,
      }),
    enabled: Boolean(from && to),
  })

  const applyPreset = (value: string) => {
    setPreset(value)
    const days = PRESETS.find((item) => item.value === value)?.days
    if (!days) return
    setFrom(daysAgo(days))
    setTo(todayISO())
  }

  const growthData = (analytics.data?.growth ?? []).map((point) => ({
    label: seriesLabel(point),
    value: seriesCount(point),
  }))
  const revenueData = (analytics.data?.revenue ?? []).map((point) => ({
    label: seriesLabel(point),
    value: seriesValue(point),
  }))
  const distribution = (analytics.data?.plan_distribution ?? []).map((item) => ({
    name: distributionLabel(item),
    value: distributionValue(item),
    color: item.color,
  }))
  const topRestaurants = [...(analytics.data?.top_restaurants ?? [])].sort(
    (a, b) => Number(b.revenue ?? 0) - Number(a.revenue ?? 0),
  )
  const summary = analytics.data?.summary

  const columns: Column<TopRestaurant>[] = [
    {
      key: 'rank',
      header: '#',
      align: 'center',
      className: 'w-12',
      cell: (row) => {
        const index = topRestaurants.findIndex((item) => item.id === row.id)
        return (
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-soft text-[11px] font-semibold text-forest">
            {index + 1}
          </span>
        )
      },
    },
    {
      key: 'name',
      header: 'Business',
      cell: (row) => (
        <div>
          <p className="text-[13px] font-semibold text-ink">{row.name}</p>
          {row.slug ? <p className="text-[11px] text-muted">/{row.slug}</p> : null}
        </div>
      ),
    },
    {
      key: 'business_type_name',
      header: 'Category',
      hideBelow: 'md',
      cell: (row) => (
        <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-200">
          {(row as { business_type_name?: string }).business_type_name ?? 'Restaurant & Cafe'}
        </span>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      hideBelow: 'md',
      cell: (row) => <span className="text-[13px]">{row.plan ?? '—'}</span>,
    },
    {
      key: 'orders',
      header: 'Orders',
      align: 'center',
      hideBelow: 'lg',
      cell: (row) => <span className="tabular-nums text-[13px]">{row.orders ?? 0}</span>,
    },
    {
      key: 'revenue',
      header: 'Revenue',
      align: 'right',
      cell: (row) => (
        <span className="tabular-nums text-[13px] font-semibold text-ink">
          {formatCurrency(row.revenue ?? 0, 'NPR', { compact: true, decimals: 0 })}
        </span>
      ),
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Platform"
        title="Analytics"
        description="Growth, revenue and plan performance across the GOSIKA platform."
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <FormField label="From" htmlFor="analytics-from" className="w-40">
              <Input
                id="analytics-from"
                type="date"
                value={from}
                max={to || undefined}
                onChange={(event) => {
                  setFrom(event.target.value)
                  setPreset('custom')
                }}
              />
            </FormField>
            <FormField label="To" htmlFor="analytics-to" className="w-40">
              <Input
                id="analytics-to"
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => {
                  setTo(event.target.value)
                  setPreset('custom')
                }}
              />
            </FormField>
            <FormField label="Category" htmlFor="analytics-category" className="w-52">
              <BusinessCategorySelect
                value={businessType}
                onChange={setBusinessType}
                className="w-full"
              />
            </FormField>
            <Button variant="secondary" onClick={() => analytics.refetch()}>
              Refresh
            </Button>
          </div>
          <FormField label="Quick range" htmlFor="analytics-preset" className="w-full sm:w-44">
            <Select
              id="analytics-preset"
              value={preset}
              onChange={(event) => applyPreset(event.target.value)}
            >
              {PRESETS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
              <option value="custom">Custom range</option>
            </Select>
          </FormField>
        </div>
      </Card>

      {analytics.isLoading ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <StatSkeleton key={index} />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <CardSkeleton className="lg:col-span-2" />
            <CardSkeleton />
          </div>
        </>
      ) : analytics.isError || !analytics.data ? (
        <Card>
          <ErrorState
            title="Could not load analytics"
            description={normalizeApiError(analytics.error).message}
            onRetry={() => analytics.refetch()}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total revenue"
              value={formatCurrency(summary?.total_revenue ?? 0, 'NPR', { compact: true, decimals: 0 })}
              change={summary?.growth_percent ?? null}
              hint="in selected range"
              icon={<BadgeDollarSign />}
              tone="accent"
            />
            <StatCard
              label="New businesses"
              value={summary?.new_restaurants ?? 0}
              hint="joined in range"
              icon={<Store />}
            />
            <StatCard
              label="Active businesses"
              value={summary?.active_restaurants ?? 0}
              hint="currently live"
              icon={<Building2 />}
            />
            <StatCard
              label="Churn rate"
              value={formatPercent(summary?.churn_rate ?? 0)}
              hint="cancelled vs active"
              icon={summary?.churn_rate && summary.churn_rate > 0 ? <Percent /> : <TrendingUp />}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <div>
                  <CardTitle>Business growth</CardTitle>
                  <CardDescription>New businesses joining the platform.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {growthData.length === 0 ? (
                  <EmptyState
                    icon={<Store />}
                    title="No growth data"
                    description="Business growth will appear here for the selected date range."
                  />
                ) : (
                  <LineTrendChart data={growthData} height={288} valueLabel="Businesses" />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Plan mix</CardTitle>
                  <CardDescription>Subscriptions by plan.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <DonutChart data={distribution} height={288} />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Revenue</CardTitle>
                <CardDescription>Subscription revenue recognised in the selected range.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {revenueData.length === 0 ? (
                <EmptyState
                  icon={<BadgeDollarSign />}
                  title="No revenue data"
                  description="Revenue will appear here once payments are recorded for this range."
                />
              ) : (
                <BarTrendChart data={revenueData} height={300} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Top businesses</CardTitle>
                <CardDescription>Ranked by revenue in the selected range.</CardDescription>
              </div>
            </CardHeader>
            <DataTable
              columns={columns}
              data={topRestaurants}
              rowKey={(row) => row.id}
              emptyIcon={<Store />}
              emptyTitle="No business performance yet"
              emptyDescription="Performance data appears once businesses start transacting."
            />
          </Card>
        </>
      )}
    </div>
  )
}
