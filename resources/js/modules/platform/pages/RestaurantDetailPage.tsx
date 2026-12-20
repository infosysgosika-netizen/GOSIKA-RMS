import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowLeft,
  Ban,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Copy,
  CreditCard,
  Eye,
  LogIn,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Play,
  Printer,
  ReceiptText,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable, type Column } from '@/components/ui/data-table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { Skeleton, StatSkeleton } from '@/components/ui/skeleton'
import { StatCard } from '@/components/ui/stat-card'
import { StatusBadge } from '@/components/ui/status-badge'
import { Switch } from '@/components/ui/input'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency, formatDate, timeAgo, titleCase } from '@/lib/utils'
import type { Branch, Subscription } from '@/types'
import { platformApi } from '../api'
import type { ImpersonateResponse, RestaurantInvoice } from '../types'
import { InfoRow, UsageMeter } from '../components/primitives'
import { SuspendRestaurantDialog } from '../components/SuspendRestaurantDialog'
import { EditRestaurantDialog } from '../components/EditRestaurantDialog'

export default function RestaurantDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const [suspendOpen, setSuspendOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [impersonateOpen, setImpersonateOpen] = useState(false)
  const [impersonation, setImpersonation] = useState<ImpersonateResponse | null>(null)

  const detail = useQuery({
    queryKey: ['platform', 'restaurants', id],
    queryFn: () => platformApi.getRestaurant(id as string),
    enabled: Boolean(id),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['platform', 'restaurants'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] })
  }

  const approve = useMutation({
    mutationFn: () => platformApi.approveRestaurant(id as string),
    onSuccess: (restaurant) => {
      toast.success(`${restaurant.name} approved`)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const activate = useMutation({
    mutationFn: () => platformApi.updateRestaurant(id as string, { status: 'active' }),
    onSuccess: (restaurant) => {
      toast.success(`${restaurant.name} activated`)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const suspend = useMutation({
    mutationFn: (reason: string) => platformApi.suspendRestaurant(id as string, reason),
    onSuccess: (restaurant) => {
      toast.success(`${restaurant.name} suspended`)
      setSuspendOpen(false)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const impersonate = useMutation({
    mutationFn: () => platformApi.impersonateRestaurant(id as string),
    onSuccess: (response) => {
      setImpersonateOpen(false)
      setImpersonation(response)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const renew = useMutation({
    mutationFn: (subscriptionId: number) => platformApi.renewSubscription(subscriptionId),
    onSuccess: () => {
      toast.success('Subscription renewed')
      queryClient.invalidateQueries({ queryKey: ['platform', 'restaurants', id] })
      queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions'] })
      queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const updateFeatureAccess = useMutation({
    mutationFn: (overrides: Record<string, boolean>) =>
      platformApi.updateRestaurantFeatures(id as string, overrides),
    onSuccess: () => {
      toast.success('Business feature access updated')
      queryClient.invalidateQueries({ queryKey: ['platform', 'restaurants', id] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  if (detail.isLoading) {
    return (
      <div className="page-container space-y-6">
        <Skeleton className="h-4 w-32" />
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <Skeleton className="h-16 w-16 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-52" />
              <Skeleton className="h-3 w-40" />
            </div>
          </div>
        </Card>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <StatSkeleton key={index} />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    )
  }

  if (detail.isError || !detail.data) {
    return (
      <div className="page-container space-y-4">
        <Link to="/platform/businesses" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to businesses
        </Link>
        <Card>
          <ErrorState
            title="Could not load this business"
            description={normalizeApiError(detail.error).message}
            onRetry={() => detail.refetch()}
          />
        </Card>
      </div>
    )
  }

  const { restaurant, branches, subscription, subscription_history, invoices, usage } = detail.data
  const featureAccess = detail.data.feature_access
  const plan = subscription?.plan
  const branchMeter = usage?.branches ?? {
    used: branches.length,
    limit: plan?.max_branches ?? null,
  }
  const staffMeter = usage?.staff ?? {
    used: restaurant.staff_count ?? 0,
    limit: plan?.max_staff ?? null,
  }

  const branchColumns: Column<Branch>[] = [
    {
      key: 'name',
      header: 'Branch',
      cell: (row) => (
        <div>
          <p className="text-[13px] font-semibold text-ink">{row.name}</p>
          <p className="text-[11px] text-muted">{row.code}</p>
        </div>
      ),
    },
    {
      key: 'city',
      header: 'Location',
      hideBelow: 'md',
      cell: (row) => <span className="text-[13px]">{row.city ?? row.address ?? '—'}</span>,
    },
    {
      key: 'manager',
      header: 'Manager',
      hideBelow: 'lg',
      cell: (row) => <span className="text-[13px]">{row.manager_name ?? '—'}</span>,
    },
    {
      key: 'phone',
      header: 'Phone',
      hideBelow: 'xl',
      cell: (row) => <span className="text-xs text-muted">{row.phone ?? '—'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.is_active ? 'active' : 'inactive'} />,
    },
    {
      key: 'created_at',
      header: 'Opened',
      align: 'right',
      hideBelow: 'lg',
      cell: (row) => <span className="text-xs text-muted">{formatDate(row.created_at)}</span>,
    },
  ]

  const invoiceColumns: Column<RestaurantInvoice>[] = [
    {
      key: 'number',
      header: 'Invoice',
      cell: (row) => (
        <Link to={`/platform/invoices/${row.id}`} className="font-mono text-xs font-semibold text-forest hover:underline">
          {row.number ?? row.reference ?? `#${row.id}`}
        </Link>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      cell: (row) => (
        <span className="tabular-nums text-[13px] font-medium text-ink">
          {formatCurrency(row.amount, row.currency ?? subscription?.currency ?? 'NPR')}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'issued',
      header: 'Issued',
      hideBelow: 'md',
      cell: (row) => <span className="text-xs text-muted">{formatDate(row.issued_at ?? row.created_at)}</span>,
    },
    {
      key: 'paid',
      header: 'Paid',
      align: 'right',
      hideBelow: 'lg',
      cell: (row) => <span className="text-xs text-muted">{formatDate(row.paid_at)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (row) => (
        <div className="flex flex-wrap justify-end gap-1">
          <Link
            to={`/platform/invoices/${row.id}`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            aria-label={`View ${row.status === 'paid' ? 'receipt' : 'invoice'} ${row.number ?? row.id}`}
          >
            <Eye className="h-3.5 w-3.5" /> {row.status === 'paid' ? 'View receipt' : 'View invoice'}
          </Link>
          {row.status === 'paid' ? (
            <Link
              to={`/platform/invoices/${row.id}?print=1`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              aria-label={`Print receipt ${row.number ?? row.id}`}
            >
              <Printer className="h-3.5 w-3.5" /> Print receipt
            </Link>
          ) : null}
        </div>
      ),
    },
  ]

  const history = subscription_history ?? []
  const setFeatureOverride = (key: string, value: boolean | null) => {
    const overrides = { ...featureAccess.overrides }
    if (value === null) {
      delete overrides[key]
    } else {
      overrides[key] = value
    }
    updateFeatureAccess.mutate(overrides)
  }

  return (
    <div className="page-container space-y-6">
      <Link to="/platform/restaurants" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to restaurants
      </Link>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="flex min-w-0 gap-4">
            <Avatar name={restaurant.name} src={restaurant.logo_url} size="xl" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">{restaurant.name}</h1>
                <StatusBadge status={restaurant.status} />
                <Badge variant="info">{(restaurant as { business_type_name?: string }).business_type_name ?? 'Restaurant & Cafe'}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted">
                /{restaurant.slug}
                {restaurant.city ? ` · ${restaurant.city}` : ''}
                {restaurant.country ? `, ${restaurant.country}` : ''}
              </p>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" /> {restaurant.owner_name} · {restaurant.owner_email}
                </span>
                {restaurant.phone ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5" /> {restaurant.phone}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5" /> Joined {formatDate(restaurant.created_at)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
           <Button variant="secondary" onClick={() => setEditOpen(true)}>
             <Pencil className="h-4 w-4" /> Edit profile
           </Button>
            <Button variant="secondary" onClick={() => setImpersonateOpen(true)}>
              <LogIn className="h-4 w-4" /> Impersonate
            </Button>
            {restaurant.status === 'pending' ? (
              <Button onClick={() => approve.mutate()} loading={approve.isPending}>
                <CheckCircle2 className="h-4 w-4" /> Approve
              </Button>
            ) : null}
            {restaurant.status === 'active' ? (
              <Button variant="danger" onClick={() => setSuspendOpen(true)}>
                <Ban className="h-4 w-4" /> Suspend
              </Button>
            ) : null}
            {restaurant.status === 'suspended' || restaurant.status === 'cancelled' ? (
              <Button onClick={() => activate.mutate()} loading={activate.isPending}>
                <Play className="h-4 w-4" /> Activate
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Branches"
          value={branches.length}
          hint={`${branchMeter.used} of ${branchMeter.limit ?? '∞'} used`}
          icon={<Building2 />}
        />
        <StatCard
          label="Staff"
          value={restaurant.staff_count ?? staffMeter.used}
          hint={`${staffMeter.used} of ${staffMeter.limit ?? '∞'} used`}
          icon={<Users />}
        />
        <StatCard
          label="Orders this month"
          value={usage?.orders_this_month ?? 0}
          hint="across all branches"
          icon={<ClipboardList />}
        />
        <StatCard
          label="Revenue this month"
          value={formatCurrency(usage?.revenue_this_month ?? 0, 'NPR', { compact: true, decimals: 0 })}
          hint="business sales"
          icon={<Wallet />}
          tone="accent"
        />
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Feature access</CardTitle>
            <CardDescription>
              {featureAccess.plan_name
                ? `Defaults come from ${featureAccess.plan_name}. Overrides affect pages and role permissions for this business.`
                : 'No active plan is assigned. Enable only the features this business should access.'}
            </CardDescription>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={updateFeatureAccess.isPending || Object.keys(featureAccess.overrides).length === 0}
            onClick={() => updateFeatureAccess.mutate({})}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Reset to plan
          </Button>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {featureAccess.features.map((feature) => (
            <div key={feature.key} className="rounded-lg border border-line bg-[#FAFBF8] p-3">
              <Switch
                checked={feature.enabled}
                onChange={(enabled) =>
                  setFeatureOverride(feature.key, enabled === feature.plan_enabled ? null : enabled)
                }
                label={feature.label}
                description={`${feature.description} Plan default: ${feature.plan_enabled ? 'included' : 'not included'}.`}
                disabled={updateFeatureAccess.isPending}
              />
              {feature.override !== null ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-2"
                  disabled={updateFeatureAccess.isPending}
                  onClick={() => setFeatureOverride(feature.key, null)}
                >
                  <RefreshCw className="h-3 w-3" /> Use plan default
                </Button>
              ) : null}
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Subscription</CardTitle>
              <CardDescription>Current plan and billing period for this business.</CardDescription>
            </div>
            {subscription ? (
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`/platform/subscriptions/${subscription.id}`}
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  Manage subscription
                </Link>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => renew.mutate(subscription.id)}
                  loading={renew.isPending}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Renewal invoice
                </Button>
              </div>
            ) : null}
          </CardHeader>
          <CardContent>
            {!subscription ? (
              <EmptyState
                icon={<CreditCard />}
                title="No subscription"
                description="This business has no active subscription. Assign a plan from the subscriptions page."
                action={
                  <Link to="/platform/subscriptions" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
                    Manage subscriptions
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-lg font-semibold text-ink">{subscription.plan.name}</p>
                    <StatusBadge status={subscription.status} />
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {titleCase(subscription.billing_cycle)} billing · {subscription.currency}
                  </p>
                  <div className="mt-4 divide-y divide-line rounded-lg border border-line px-4">
                    <InfoRow label="Amount" value={formatCurrency(subscription.amount, subscription.currency)} />
                    <InfoRow label="Starts" value={formatDate(subscription.starts_at)} />
                    <InfoRow label="Renews" value={formatDate(subscription.ends_at)} />
                    <InfoRow label="Trial ends" value={formatDate(subscription.trial_ends_at)} />
                    <InfoRow
                      label="Days remaining"
                      value={Math.max(
                        0,
                        Math.ceil(
                          (new Date(subscription.ends_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
                        ),
                      )}
                    />
                  </div>
                </div>

                <div>
                  <p className="text-[13px] font-semibold text-ink">Plan limits</p>
                  <div className="mt-3 space-y-4 rounded-lg border border-line px-4 py-4">
                    <UsageMeter label="Branches" used={branchMeter.used} limit={branchMeter.limit} />
                    <UsageMeter label="Staff" used={staffMeter.used} limit={staffMeter.limit} />
                    {usage?.storage ? (
                      <UsageMeter
                        label="Storage"
                        used={usage.storage.used}
                        limit={usage.storage.limit}
                        suffix="MB"
                      />
                    ) : null}
                  </div>
                </div>
              </div>
            )}

            {history.length > 0 ? (
              <div className="mt-6">
                <p className="mb-2 text-[13px] font-semibold text-ink">Subscription history</p>
                <ul className="divide-y divide-line rounded-lg border border-line">
                  {history.map((item: Subscription) => (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                      <div>
                        <p className="text-[13px] font-medium text-ink">{item.plan?.name ?? 'Plan'}</p>
                        <p className="text-[11px] text-muted">
                          {formatDate(item.starts_at)} – {formatDate(item.ends_at)} · {titleCase(item.billing_cycle)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-medium text-ink">
                          {formatCurrency(item.amount, item.currency)}
                        </span>
                        <StatusBadge status={item.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Usage</CardTitle>
              <CardDescription>Current consumption against plan limits.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <UsageMeter label="Branches" used={branchMeter.used} limit={branchMeter.limit} />
            <UsageMeter label="Staff accounts" used={staffMeter.used} limit={staffMeter.limit} />
            {usage?.storage ? (
              <UsageMeter label="Storage" used={usage.storage.used} limit={usage.storage.limit} suffix="MB" />
            ) : null}
            <div className="rounded-lg border border-line bg-[#FAFBF8] p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Contact</p>
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-ink">
                <Mail className="h-3.5 w-3.5 text-muted" /> {restaurant.owner_email}
              </p>
              {restaurant.address ? (
                <p className="mt-1 inline-flex items-start gap-1.5 text-xs text-muted">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {restaurant.address}
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Branches</CardTitle>
            <CardDescription>{branches.length} branch{branches.length === 1 ? '' : 'es'} registered.</CardDescription>
          </div>
        </CardHeader>
        <DataTable
          columns={branchColumns}
          data={branches}
          rowKey={(row) => row.id}
          emptyIcon={<Building2 />}
          emptyTitle="No branches yet"
          emptyDescription="This business has not created any branches."
        />
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Invoices</CardTitle>
            <CardDescription>Billing history for this business.</CardDescription>
          </div>
        </CardHeader>
        <DataTable
          columns={invoiceColumns}
          data={invoices ?? []}
          rowKey={(row) => row.id}
          emptyIcon={<ReceiptText />}
          emptyTitle="No invoices"
          emptyDescription="Invoices will appear once this business is billed."
        />
      </Card>

      <SuspendRestaurantDialog
        open={suspendOpen}
        onOpenChange={setSuspendOpen}
        restaurantName={restaurant.name}
        onSubmit={async (reason) => {
          await suspend.mutateAsync(reason)
        }}
      />

      <EditRestaurantDialog
       restaurant={restaurant}
       open={editOpen}
       onOpenChange={setEditOpen}
      />

      <ConfirmDialog
        open={impersonateOpen}
        onOpenChange={setImpersonateOpen}
        title="Start impersonation session?"
        description={`You will receive a time-limited support token for ${restaurant.name}. This action is audited.`}
        confirmLabel="Start session"
        variant="primary"
        loading={impersonate.isPending}
        onConfirm={() => impersonate.mutate()}
      />

      <Dialog open={Boolean(impersonation)} onOpenChange={(open) => !open && setImpersonation(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Impersonation session ready</DialogTitle>
            <DialogDescription>
              {impersonation?.message ?? 'Use this secure access link to open the business workspace.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {impersonation?.url ? (
              <a
                href={impersonation.url}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: 'primary', size: 'md', className: 'w-full' })}
              >
                <LogIn className="h-4 w-4" /> Open business workspace
              </a>
            ) : null}
            {impersonation?.token ? (
              <div>
                <p className="mb-1 text-xs font-medium text-muted">Support token</p>
                <div className="flex items-center gap-2 rounded-lg border border-line bg-[#FAFBF8] px-3 py-2">
                  <code className="min-w-0 flex-1 truncate text-[11px] text-ink">{impersonation.token}</code>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Copy support token"
                    onClick={() => {
                      if (!impersonation.token) return
                      navigator.clipboard.writeText(impersonation.token).then(
                        () => toast.success('Token copied'),
                        () => toast.error('Could not copy token'),
                      )
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ) : null}
            {impersonation?.expires_at ? (
              <p className="text-xs text-muted">Expires {timeAgo(impersonation.expires_at)}.</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setImpersonation(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
