import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Ban, CheckCircle2, Eye, MoreHorizontal, Pencil, Play, Plus, Store } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataTable, type Column, type SortState } from '@/components/ui/data-table'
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
import { StatusBadge } from '@/components/ui/status-badge'
import { normalizeApiError, getData } from '@/lib/api/client'
import type { BusinessType } from '@/modules/business/api'
import { Badge } from '@/components/ui/badge'
import { formatDate, titleCase } from '@/lib/utils'
import { platformApi } from '../api'
import type { PlatformRestaurant } from '../types'
import { FilterTabs } from '../components/primitives'
import { useDebouncedValue } from '../components/hooks'
import { EditRestaurantDialog } from '../components/EditRestaurantDialog'
import { RegisterRestaurantDialog } from '../components/RegisterRestaurantDialog'
import { SuspendRestaurantDialog } from '../components/SuspendRestaurantDialog'

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'trial', label: 'Trial' },
  { value: 'pending', label: 'Pending' },
  { value: 'suspended', label: 'Suspended' },
]

export default function RestaurantsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const status = searchParams.get('status') ?? 'all'
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search)
  const [planId, setPlanId] = useState('')
  const [businessType, setBusinessType] = useState('')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<SortState>({ key: 'created_at', dir: 'desc' })
  const [createOpen, setCreateOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<PlatformRestaurant | null>(null)
  const [suspendTarget, setSuspendTarget] = useState<PlatformRestaurant | null>(null)

  const setStatus = (value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value === 'all') next.delete('status')
    else next.set('status', value)
    setSearchParams(next, { replace: true })
    setPage(1)
  }

  const plans = useQuery({
    queryKey: ['platform', 'plans'],
    queryFn: platformApi.listPlans,
  })

  const categories = useQuery({
    queryKey: ['platform', 'business-categories'],
    queryFn: () => getData<BusinessType[]>('/platform/business-categories'),
  })

  const params = {
    page,
    per_page: 15,
    search: debouncedSearch || undefined,
    status: status === 'all' ? undefined : status,
    plan_id: planId || undefined,
    business_type: businessType || undefined,
    sort_by: sort.key,
    sort_dir: sort.dir,
  }

  const restaurants = useQuery({
    queryKey: ['platform', 'restaurants', params],
    queryFn: () => platformApi.listRestaurants(params),
    placeholderData: keepPreviousData,
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['platform', 'restaurants'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] })
  }

  const approve = useMutation({
    mutationFn: (id: number) => platformApi.approveRestaurant(id),
    onSuccess: (restaurant) => {
      toast.success(`${restaurant.name} approved`)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const activate = useMutation({
    mutationFn: (id: number) => platformApi.updateRestaurant(id, { status: 'active' }),
    onSuccess: (restaurant) => {
      toast.success(`${restaurant.name} activated`)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const suspend = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      platformApi.suspendRestaurant(id, reason),
    onSuccess: (restaurant) => {
      toast.success(`${restaurant.name} suspended`)
      setSuspendTarget(null)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const onSortChange = (key: string) =>
    setSort((previous) =>
      previous.key === key
        ? { key, dir: previous.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' },
    )

  const columns: Column<PlatformRestaurant>[] = [
    {
      key: 'name',
      header: 'Business',
      sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={row.name} src={row.logo_url} size="md" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-ink">{row.name}</p>
            <p className="truncate text-[11px] text-muted">/{row.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'business_type_name',
      header: 'Category',
      hideBelow: 'md',
      cell: (row) => (
        <Badge variant="info">{row.business_type_name ?? 'Restaurant & Cafe'}</Badge>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      hideBelow: 'lg',
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-[13px] text-ink">{row.owner_name}</p>
          <p className="truncate text-[11px] text-muted">{row.owner_email}</p>
        </div>
      ),
    },
    {
      key: 'branches_count',
      header: 'Branches',
      sortable: true,
      align: 'center',
      hideBelow: 'md',
      cell: (row) => <span className="tabular-nums text-[13px]">{row.branches_count ?? 0}</span>,
    },
    {
      key: 'plan',
      header: 'Plan',
      cell: (row) => {
        const plan = row.subscription?.plan?.name ?? row.plan_name
        return plan ? (
          <div>
            <p className="text-[13px] font-medium text-ink">{plan}</p>
            <p className="text-[11px] text-muted">
              {row.subscription ? titleCase(row.subscription.billing_cycle) : 'No subscription'}
            </p>
          </div>
        ) : (
          <span className="text-xs text-muted">—</span>
        )
      },
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'created_at',
      header: 'Joined',
      sortable: true,
      hideBelow: 'xl',
      cell: (row) => <span className="text-xs text-muted">{formatDate(row.created_at)}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${row.name}`}
              onClick={(event) => event.stopPropagation()}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent onClick={(event) => event.stopPropagation()}>
            <DropdownMenuLabel>Manage</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => navigate(`/platform/businesses/${row.id}`)}>
              <Eye className="h-4 w-4" /> View details
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setEditTarget(row)}>
              <Pencil className="h-4 w-4" /> Edit business
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {row.status === 'pending' ? (
              <DropdownMenuItem
                onSelect={() => approve.mutate(row.id)}
                disabled={approve.isPending && approve.variables === row.id}
              >
                <CheckCircle2 className="h-4 w-4" /> Approve business
              </DropdownMenuItem>
            ) : null}
            {row.status === 'suspended' || row.status === 'cancelled' ? (
              <DropdownMenuItem
                onSelect={() => activate.mutate(row.id)}
                disabled={activate.isPending && activate.variables === row.id}
              >
                <Play className="h-4 w-4" /> Activate business
              </DropdownMenuItem>
            ) : null}
            {row.status === 'active' ? (
              <DropdownMenuItem variant="danger" onSelect={() => setSuspendTarget(row)}>
                <Ban className="h-4 w-4" /> Suspend business
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]

  const rows = restaurants.data?.data ?? []
  const hasFilters = Boolean(debouncedSearch || planId || businessType || status !== 'all')

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Platform"
        title="Businesses"
        description="Every business workspace across all industries on GOSIKA, with subscription and module controls."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Register business
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
          <FilterTabs items={STATUS_TABS} value={status} onChange={setStatus} />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value)
                setPage(1)
              }}
              placeholder="Search name, owner, email…"
              containerClassName="sm:w-64"
              aria-label="Search businesses"
            />
            <Select
              value={businessType}
              onChange={(event) => {
                setBusinessType(event.target.value)
                setPage(1)
              }}
              aria-label="Filter by category"
              className="sm:w-48"
            >
              <option value="">All categories</option>
              {(categories.data ?? []).map((cat) => (
                <option key={cat.code} value={cat.code}>
                  {cat.name}
                </option>
              ))}
            </Select>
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
          data={rows}
          loading={restaurants.isLoading}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={onSortChange}
          onRowClick={(row) => navigate(`/platform/businesses/${row.id}`)}
          emptyIcon={<Store />}
          emptyTitle={hasFilters ? 'No businesses match these filters' : 'No businesses yet'}
          emptyDescription={
            hasFilters
              ? 'Try a different search or clear the status, category, and plan filters.'
              : 'Register your first business to start onboarding.'
          }
          emptyAction={
            hasFilters ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('')
                  setPlanId('')
                  setBusinessType('')
                  setStatus('all')
                }}
              >
                Clear filters
              </Button>
            ) : (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> Register business
              </Button>
            )
          }
        />

        {restaurants.isError ? (
          <div className="border-t border-line px-5 py-3 text-xs text-danger">
            {normalizeApiError(restaurants.error).message}{' '}
            <button className="font-semibold underline" onClick={() => restaurants.refetch()}>
              Retry
            </button>
          </div>
        ) : null}

        <div className="border-t border-line px-5 py-3">
          <Pagination
            meta={restaurants.data?.meta}
            page={page}
            onPageChange={setPage}
            totalLabel="businesses"
          />
        </div>
      </Card>

      <RegisterRestaurantDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        plans={plans.data ?? []}
        categories={categories.data ?? []}
      />

      <EditRestaurantDialog
        restaurant={editTarget}
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null)
        }}
      />

      <SuspendRestaurantDialog
        open={Boolean(suspendTarget)}
        onOpenChange={(open) => {
          if (!open) setSuspendTarget(null)
        }}
        restaurantName={suspendTarget?.name ?? ''}
        onSubmit={async (reason) => {
          if (!suspendTarget) return
          await suspend.mutateAsync({ id: suspendTarget.id, reason })
        }}
      />
    </div>
  )
}
