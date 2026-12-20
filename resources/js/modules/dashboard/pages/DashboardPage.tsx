import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RefreshCcw } from 'lucide-react'
import { Button, ErrorState, PageHeader } from '@/components/ui'
import { useAuthStore } from '@/stores/auth-store'
import { dateRangeFor } from '@/lib/utils'
import { dashboardApi } from '../api'
import type { DashboardFilters } from '../types'
import { DashboardFiltersBar } from '../components/DashboardFilters'
import { DashboardKpis } from '../components/DashboardKpis'
import { SalesOverviewChart } from '../components/SalesOverviewChart'
import { BestSellersList } from '../components/BestSellersList'
import { RecentOrdersTable } from '../components/RecentOrdersTable'
import { RecentActivityFeed } from '../components/RecentActivityFeed'
import { QuickActions } from '../components/QuickActions'
import { IndustryWorkspacePanel } from '../components/IndustryWorkspacePanel'
import { getIndustryWorkspace } from '@/config/industry-workspaces'

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user)
  const activeBranchId = useAuthStore((s) => s.activeBranchId)
  const branches = user?.branches ?? []
  const businessType = (user?.tenant as { business_type?: string } | null | undefined)?.business_type
  const ws = useMemo(() => getIndustryWorkspace(businessType), [businessType])

  const [filters, setFilters] = useState<DashboardFilters>(() => ({
    ...dateRangeFor('today'),
    branch_id: activeBranchId ?? 'all',
  }))

  const query = useQuery({
    queryKey: ['dashboard', filters],
    queryFn: () => dashboardApi.get(filters),
    staleTime: 30_000,
  })

  const currency = user?.tenant?.currency ?? 'NPR'
  const activeBranchName = useMemo(() => {
    if (filters.branch_id === 'all' || !filters.branch_id) return 'All accessible branches'
    return branches.find((b) => b.id === filters.branch_id)?.name ?? 'Selected branch'
  }, [branches, filters.branch_id])

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title={ws.dashboardTitle}
        description={ws.dashboardSubtitle}
        actions={
          <Button variant="secondary" size="sm" onClick={() => query.refetch()} loading={query.isFetching}>
            <RefreshCcw className="h-4 w-4" /> Refresh
          </Button>
        }
      >
        <p className="mt-2 text-xs text-muted">
          Active branch: <span className="font-medium text-ink">{activeBranchName}</span>
        </p>
      </PageHeader>

      <IndustryWorkspacePanel businessType={businessType} />

      <DashboardFiltersBar value={filters} branches={branches} onChange={setFilters} />

      {query.isError ? (
        <ErrorState
          title="Could not load dashboard"
          description="The dashboard data could not be fetched. Please try again."
          onRetry={() => query.refetch()}
        />
      ) : (
        <>
          <DashboardKpis summary={query.data?.summary} loading={query.isLoading} currency={currency} businessType={businessType} />

          <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <SalesOverviewChart data={query.data?.sales_overview} currency={currency} />
            <BestSellersList items={query.data?.best_sellers} currency={currency} />
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <RecentOrdersTable orders={query.data?.recent_orders} loading={query.isLoading} currency={currency} />
            <RecentActivityFeed items={query.data?.recent_activities} />
          </div>

          <QuickActions businessType={businessType} />
        </>
      )}
    </div>
  )
}
