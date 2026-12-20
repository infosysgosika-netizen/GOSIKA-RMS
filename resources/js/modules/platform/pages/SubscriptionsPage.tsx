import { useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  AlertTriangle,
  CreditCard,
  FlaskConical,
  MoreHorizontal,
  RefreshCw,
  Repeat,
  Users,
  XCircle,
} from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataTable, type Column } from '@/components/ui/data-table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Select } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { Pagination } from '@/components/ui/pagination'
import { SearchInput } from '@/components/ui/search-input'
import { StatCard } from '@/components/ui/stat-card'
import { StatusBadge } from '@/components/ui/status-badge'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency, formatDate, titleCase } from '@/lib/utils'
import type { Subscription } from '@/types'
import { platformApi } from '../api'
import type { ChangePlanPayload } from '../types'
import { BusinessCategorySelect } from '../components/BusinessCategorySelect'
import { FilterTabs } from '../components/primitives'
import { useDebouncedValue } from '../components/hooks'
import { CancelSubscriptionDialog, ChangePlanDialog } from '../components/SubscriptionDialogs'

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'trialing', label: 'Trialing' },
  { value: 'past_due', label: 'Past due' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'expired', label: 'Expired' },
]

const SUMMARY_STATUSES = ['active', 'trialing', 'past_due', 'cancelled']

export default function SubscriptionsPage() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('all')
  const [planId, setPlanId] = useState('')
  const [businessType, setBusinessType] = useState('')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search)
  const [page, setPage] = useState(1)
  const [changeTarget, setChangeTarget] = useState<Subscription | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Subscription | null>(null)

  const plans = useQuery({
    queryKey: ['platform', 'plans'],
    queryFn: platformApi.listPlans,
  })

  const summary = useQuery({
    queryKey: ['platform', 'subscriptions', 'summary'],
    queryFn: async () => {
      const [all, ...byStatus] = await Promise.all([
        platformApi.listSubscriptions({ per_page: 1 }),
        ...SUMMARY_STATUSES.map((value) =>
          platformApi.listSubscriptions({ per_page: 1, status: value }),
        ),
      ])
      const totals = Object.fromEntries(
        SUMMARY_STATUSES.map((value, index) => [value, byStatus[index]?.meta?.total ?? 0]),
      ) as Record<string, number>
      return {
        total: all.meta?.total ?? 0,
        active: totals.active ?? 0,
        trialing: totals.trialing ?? 0,
        past_due: totals.past_due ?? 0,
        cancelled: totals.cancelled ?? 0,
      }
    },
  })

  const params = {
    page,
    per_page: 15,
    search: debouncedSearch || undefined,
    status: status === 'all' ? undefined : status,
    plan_id: planId || undefined,
    business_type: businessType || undefined,
  }

  const subscriptions = useQuery({
    queryKey: ['platform', 'subscriptions', params],
    queryFn: () => platformApi.listSubscriptions(params),
    placeholderData: keepPreviousData,
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] })
  }

  const renew = useMutation({
    mutationFn: (id: number) => platformApi.renewSubscription(id),
    onSuccess: () => {
      toast.success('Subscription renewed')
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const changePlan = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ChangePlanPayload }) =>
      platformApi.changeSubscriptionPlan(id, payload),
    onSuccess: () => {
      toast.success('Subscription plan updated')
      setChangeTarget(null)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const cancel = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      platformApi.cancelSubscription(id, reason || undefined),
    onSuccess: () => {
      toast.success('Subscription cancelled')
      setCancelTarget(null)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const columns: Column<Subscription>[] = [
    {
      key: 'tenant',
      header: 'Business',
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-ink">
            {row.tenant?.name ?? `Tenant #${row.tenant_id}`}
          </p>
          <p className="truncate text-[11px] text-muted">
            {row.tenant?.slug ? `/${row.tenant.slug}` : `Subscription #${row.id}`}
          </p>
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
      cell: (row) => (
        <div>
          <p className="text-[13px] font-medium text-ink">{row.plan?.name ?? '—'}</p>
          <p className="text-[11px] text-muted">{titleCase(row.billing_cycle)}</p>
        </div>
      ),
    },
    {
      key: 'cycle',
      header: 'Cycle',
      hideBelow: 'xl',
      cell: (row) => <span className="text-[13px]">{titleCase(row.billing_cycle)}</span>,
    },
    {
      key: 'period',
      header: 'Period',
      hideBelow: 'md',
      cell: (row) => (
        <div>
          <p className="text-[13px] text-ink">
            {formatDate(row.starts_at)} – {formatDate(row.ends_at)}
          </p>
          {row.trial_ends_at ? (
            <p className="text-[11px] text-muted">Trial ends {formatDate(row.trial_ends_at)}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      cell: (row) => (
        <span className="tabular-nums text-[13px] font-medium text-ink">
          {formatCurrency(row.amount, row.currency)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => {
        const closed = row.status === 'cancelled' || row.status === 'expired'
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for subscription ${row.id}`}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Manage</DropdownMenuLabel>
              <DropdownMenuItem asChild>
                <Link to={`/platform/subscriptions/${row.id}`}>
                  <CreditCard className="h-4 w-4" /> View details
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => renew.mutate(row.id)}
                disabled={closed || (renew.isPending && renew.variables === row.id)}
              >
                <RefreshCw className="h-4 w-4" /> Generate renewal invoice
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setChangeTarget(row)} disabled={closed}>
                <Repeat className="h-4 w-4" /> Change plan
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="danger"
                onSelect={() => setCancelTarget(row)}
                disabled={closed}
              >
                <XCircle className="h-4 w-4" /> Cancel subscription
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      },
    },
  ]

  const stats = summary.data

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Platform"
        title="Subscriptions"
        description="Manage billing cycles, plan changes and renewals across every business."
        actions={
          <Link to="/platform/plans" className={buttonVariants({ variant: 'secondary', size: 'md' })}>
            Manage plans
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total subscriptions" value={stats?.total ?? 0} icon={<CreditCard />} hint="all time" />
        <StatCard label="Active" value={stats?.active ?? 0} icon={<Users />} hint="paying accounts" />
        <StatCard label="Trialing" value={stats?.trialing ?? 0} icon={<FlaskConical />} hint="in trial" />
        <StatCard
          label="Past due"
          value={stats?.past_due ?? 0}
          icon={<AlertTriangle />}
          hint="needs follow-up"
          tone="accent"
        />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
          <FilterTabs
            items={STATUS_TABS}
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
          />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value)
                setPage(1)
              }}
              placeholder="Search business…"
              containerClassName="sm:w-60"
              aria-label="Search subscriptions"
            />
            <BusinessCategorySelect
              value={businessType}
              onChange={(value) => {
                setBusinessType(value)
                setPage(1)
              }}
            />
            <Select
              value={planId}
              onChange={(event) => {
                setPlanId(event.target.value)
                setPage(1)
              }}
              aria-label="Filter by plan"
              className="sm:w-44"
            >
              <option value="">All plans</option>
              {(plans.data ?? []).map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={subscriptions.data?.data ?? []}
          loading={subscriptions.isLoading}
          rowKey={(row) => row.id}
          emptyIcon={<CreditCard />}
          emptyTitle="No subscriptions found"
          emptyDescription="Subscriptions will appear here when businesses are registered on a plan."
        />

        {subscriptions.isError ? (
          <div className="border-t border-line px-5 py-3 text-xs text-danger">
            {normalizeApiError(subscriptions.error).message}{' '}
            <button className="font-semibold underline" onClick={() => subscriptions.refetch()}>
              Retry
            </button>
          </div>
        ) : null}

        <div className="border-t border-line px-5 py-3">
          <Pagination
            meta={subscriptions.data?.meta}
            page={page}
            onPageChange={setPage}
            totalLabel="subscriptions"
          />
        </div>
      </Card>

      <ChangePlanDialog
        open={Boolean(changeTarget)}
        onOpenChange={(open) => {
          if (!open) setChangeTarget(null)
        }}
        subscription={changeTarget}
        plans={plans.data ?? []}
        onSubmit={async (payload) => {
          if (!changeTarget) return
          await changePlan.mutateAsync({ id: changeTarget.id, payload })
        }}
      />

      <CancelSubscriptionDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null)
        }}
        subscription={cancelTarget}
        onSubmit={async (reason) => {
          if (!cancelTarget) return
          await cancel.mutateAsync({ id: cancelTarget.id, reason })
        }}
      />
    </div>
  )
}
