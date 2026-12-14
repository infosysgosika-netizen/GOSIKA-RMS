import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowLeft,
  Ban,
  CalendarPlus,
  CheckCircle2,
  Play,
  ReceiptText,
  RefreshCw,
  Repeat,
  XCircle,
} from 'lucide-react'
import { UsageLimitsBar } from '@/components/billing'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DataTable, type Column } from '@/components/ui/data-table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FormField } from '@/components/ui/form-field'
import { Input, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/ui/status-badge'
import { ErrorState } from '@/components/ui/states'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency, formatDate, titleCase } from '@/lib/utils'
import { platformApi } from '../api'
import { InfoRow } from '../components/primitives'
import { CancelSubscriptionDialog, ChangePlanDialog } from '../components/SubscriptionDialogs'
import type { ChangePlanPayload } from '../types'

export default function SubscriptionDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const [changeOpen, setChangeOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [extendOpen, setExtendOpen] = useState(false)
  const [suspendOpen, setSuspendOpen] = useState(false)
  const [extendDays, setExtendDays] = useState('14')
  const [extendReason, setExtendReason] = useState('')
  const [suspendReason, setSuspendReason] = useState('')

  const detail = useQuery({
    queryKey: ['platform', 'subscriptions', 'detail', id],
    queryFn: () => platformApi.getSubscription(id as string),
    enabled: Boolean(id),
  })

  const plans = useQuery({
    queryKey: ['platform', 'plans'],
    queryFn: platformApi.listPlans,
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] })
  }

  const renew = useMutation({
    mutationFn: () => platformApi.renewSubscription(id as string),
    onSuccess: () => {
      toast.success('Renewal invoice generated')
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const changePlan = useMutation({
    mutationFn: (payload: ChangePlanPayload) => platformApi.changeSubscriptionPlan(id as string, payload),
    onSuccess: () => {
      toast.success('Subscription plan updated')
      setChangeOpen(false)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const extend = useMutation({
    mutationFn: () => platformApi.extendSubscription(id as string, { days: Number(extendDays), reason: extendReason }),
    onSuccess: () => {
      toast.success(`Extended subscription by ${extendDays} days`)
      setExtendOpen(false)
      setExtendReason('')
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const suspend = useMutation({
    mutationFn: () => platformApi.suspendSubscription(id as string, suspendReason),
    onSuccess: () => {
      toast.success('Subscription suspended')
      setSuspendOpen(false)
      setSuspendReason('')
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const reactivate = useMutation({
    mutationFn: () => platformApi.reactivateSubscription(id as string),
    onSuccess: () => {
      toast.success('Subscription reactivated')
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const cancel = useMutation({
    mutationFn: (reason: string) => platformApi.cancelSubscription(id as string, reason || undefined),
    onSuccess: () => {
      toast.success('Subscription cancelled')
      setCancelOpen(false)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  if (detail.isLoading) {
    return (
      <div className="page-container space-y-6">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    )
  }

  if (detail.isError || !detail.data) {
    return (
      <div className="page-container space-y-4">
        <Link to="/platform/subscriptions" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to subscriptions
        </Link>
        <Card>
          <ErrorState
            title="Could not load subscription"
            description={normalizeApiError(detail.error).message}
            onRetry={() => detail.refetch()}
          />
        </Card>
      </div>
    )
  }

  const { subscription, tenant, usage, histories, invoices, payments } = detail.data
  const remainingDays = Math.max(
    0,
    Math.ceil((new Date(subscription.ends_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
  )

  const invoiceColumns: Column<NonNullable<typeof invoices>[number]>[] = [
    {
      key: 'number',
      header: 'Invoice',
      cell: (row) => (
        <Link to={`/platform/invoices/${row.id}`} className="font-mono text-xs font-semibold text-forest hover:underline">
          {row.number}
        </Link>
      ),
    },
    { key: 'type', header: 'Type', cell: (row) => <span className="text-xs capitalize">{row.type ?? 'subscription'}</span> },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      cell: (row) => <span className="font-medium">{formatCurrency(row.total, row.currency)}</span>,
    },
    {
      key: 'balance_due',
      header: 'Balance due',
      align: 'right',
      cell: (row) => <span className="text-xs text-muted">{formatCurrency(row.balance_due, row.currency)}</span>,
    },
    { key: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
    { key: 'issued_at', header: 'Issued', cell: (row) => <span className="text-xs text-muted">{formatDate(row.issued_at)}</span> },
  ]

  return (
    <div className="page-container space-y-6">
      <Link to="/platform/subscriptions" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to subscriptions
      </Link>

      <Card className="p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-semibold text-ink">
                {tenant?.name ?? `Tenant #${subscription.tenant_id}`} · {subscription.plan?.name}
              </h1>
              <StatusBadge status={subscription.status} />
            </div>
            <p className="mt-1 text-sm text-muted">
              Subscription #{subscription.id} · {titleCase(subscription.billing_cycle)} · {formatCurrency(subscription.amount, subscription.currency)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => renew.mutate()} loading={renew.isPending}>
              <RefreshCw className="h-4 w-4" /> Generate renewal invoice
            </Button>
            <Button variant="secondary" onClick={() => setChangeOpen(true)}>
              <Repeat className="h-4 w-4" /> Change plan
            </Button>
            <Button variant="secondary" onClick={() => setExtendOpen(true)}>
              <CalendarPlus className="h-4 w-4" /> Extend
            </Button>
            {subscription.status === 'suspended' || subscription.status === 'cancelled' || subscription.status === 'expired' ? (
              <Button onClick={() => reactivate.mutate()} loading={reactivate.isPending}>
                <Play className="h-4 w-4" /> Reactivate
              </Button>
            ) : (
              <Button variant="outline" onClick={() => setSuspendOpen(true)}>
                <Ban className="h-4 w-4" /> Suspend
              </Button>
            )}
            {subscription.status !== 'cancelled' ? (
              <Button variant="danger" onClick={() => setCancelOpen(true)}>
                <XCircle className="h-4 w-4" /> Cancel
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Restaurant profile</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-line">
            <InfoRow label="Restaurant" value={tenant ? <Link to={`/platform/restaurants/${tenant.id}`} className="text-forest hover:underline">{tenant.name}</Link> : '—'} />
            <InfoRow label="Owner" value={tenant?.owner_name ?? '—'} />
            <InfoRow label="Billing email" value={tenant?.billing_email ?? tenant?.owner_email ?? '—'} />
            <InfoRow label="Contact" value={tenant?.billing_phone ?? tenant?.phone ?? '—'} />
            <InfoRow label="Registered" value={formatDate(tenant?.created_at)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Subscription lifecycle</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-line">
            <InfoRow label="Plan" value={subscription.plan?.name ?? '—'} />
            <InfoRow label="Cycle" value={titleCase(subscription.billing_cycle)} />
            <InfoRow label="Start date" value={formatDate(subscription.starts_at)} />
            <InfoRow label="Renewal / end date" value={formatDate(subscription.ends_at)} />
            <InfoRow label="Remaining days" value={`${remainingDays} day(s)`} />
            <InfoRow label="Grace period ends" value={subscription.grace_ends_at ? formatDate(subscription.grace_ends_at) : '—'} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Usage & limits</CardTitle>
            <CardDescription>Current consumption against plan entitlements.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <UsageLimitsBar label="Branches" used={usage?.branches_used ?? 0} limit={usage?.branches_limit} />
            <UsageLimitsBar label="Active staff" used={usage?.staff_used ?? 0} limit={usage?.staff_limit} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Subscription history</CardTitle>
          <CardDescription>Audited timeline of plan changes, renewals, extensions, and status transitions.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {(histories ?? []).length === 0 ? (
            <p className="p-5 text-sm text-muted">No subscription history recorded yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {(histories ?? []).map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div>
                    <p className="text-[13px] font-semibold text-ink">
                      {titleCase(item.change_type)}: {item.from_plan ? `${item.from_plan.name} → ` : ''}{item.to_plan?.name ?? 'Plan'}
                    </p>
                    <p className="text-xs text-muted">
                      {formatDate(item.effective_at)} · {titleCase(item.billing_cycle)}
                      {item.reason ? ` · ${item.reason}` : ''}
                      {item.actor ? ` · by ${item.actor.name}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {item.invoice ? (
                      <Link to={`/platform/invoices/${item.invoice.id}`} className="font-mono text-xs text-forest hover:underline">
                        {item.invoice.number}
                      </Link>
                    ) : null}
                    <span className="text-xs font-medium text-ink">{formatCurrency(item.new_amount, item.currency)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Invoices</CardTitle>
              <CardDescription>Invoices issued for this restaurant.</CardDescription>
            </div>
            <ReceiptText className="h-4 w-4 text-muted" />
          </CardHeader>
          <DataTable columns={invoiceColumns} data={invoices ?? []} rowKey={(row) => row.id} emptyTitle="No invoices" />
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent payments</CardTitle>
              <CardDescription>Verified and pending payments.</CardDescription>
            </div>
            <CheckCircle2 className="h-4 w-4 text-muted" />
          </CardHeader>
          <CardContent className="p-0">
            {(payments ?? []).length === 0 ? (
              <p className="p-5 text-sm text-muted">No payments recorded yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {(payments ?? []).map((p) => (
                  <li key={p.id} className="flex items-center justify-between px-5 py-3">
                    <div>
                      <Link to={`/platform/payments/${p.id}`} className="font-mono text-xs font-semibold text-forest hover:underline">
                        {p.reference}
                      </Link>
                      <p className="text-xs text-muted">{titleCase(p.method)} · {formatDate(p.paid_at ?? p.created_at)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold">{formatCurrency(p.amount, p.currency)}</span>
                      <StatusBadge status={p.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <ChangePlanDialog
        open={changeOpen}
        onOpenChange={setChangeOpen}
        subscription={subscription}
        plans={plans.data ?? []}
        onSubmit={async (payload) => {
          await changePlan.mutateAsync(payload)
        }}
      />

      <CancelSubscriptionDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        subscription={subscription}
        onSubmit={async (reason) => {
          await cancel.mutateAsync(reason)
        }}
      />

      <Dialog open={extendOpen} onOpenChange={setExtendOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Extend subscription</DialogTitle>
            <DialogDescription>Add days to the current subscription validity. This action is audited.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <FormField label="Days to extend" required>
              <Input type="number" min={1} max={365} value={extendDays} onChange={(e) => setExtendDays(e.target.value)} />
            </FormField>
            <FormField label="Reason" required>
              <Textarea value={extendReason} onChange={(e) => setExtendReason(e.target.value)} placeholder="Reason for extension" />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setExtendOpen(false)}>Cancel</Button>
            <Button onClick={() => extend.mutate()} loading={extend.isPending} disabled={!extendReason.trim()}>Extend</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={suspendOpen}
        onOpenChange={setSuspendOpen}
        title="Suspend subscription?"
        description="Suspending restricts paid plan access until reactivated."
        confirmLabel="Suspend"
        variant="danger"
        loading={suspend.isPending}
        onConfirm={() => {
          if (!suspendReason.trim()) {
            setSuspendReason('Suspended by platform administrator')
          }
          suspend.mutate()
        }}
      />
    </div>
  )
}
