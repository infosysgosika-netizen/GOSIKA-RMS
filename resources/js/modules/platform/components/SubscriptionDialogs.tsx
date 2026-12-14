import { useEffect, useState } from 'react'
import { AlertTriangle, Ban, CalendarPlus, Play, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FormField } from '@/components/ui/form-field'
import { Input, Select, Textarea } from '@/components/ui/input'
import { formatCurrency, formatDate, titleCase } from '@/lib/utils'
import type { Subscription, SubscriptionPlan } from '@/types'
import type { BillingCycle, ChangePlanPayload, ExtendSubscriptionPayload } from '../types'

export function ChangePlanDialog({
  open,
  onOpenChange,
  subscription,
  plans,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  subscription: Subscription | null
  plans: SubscriptionPlan[]
  onSubmit: (payload: ChangePlanPayload) => Promise<void>
}) {
  const [planId, setPlanId] = useState('')
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open && subscription) {
      setPlanId(String(subscription.plan?.id ?? ''))
      setCycle(subscription.billing_cycle)
      setError(null)
    }
  }, [open, subscription])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!planId) {
      setError('Select a plan to continue.')
      return
    }
    setError(null)
    setBusy(true)
    try {
      await onSubmit({ plan_id: Number(planId), billing_cycle: cycle })
    } finally {
      setBusy(false)
    }
  }

  const selectedPlan = plans.find((plan) => String(plan.id) === planId)
  const price =
    selectedPlan === undefined
      ? null
      : cycle === 'annual'
        ? selectedPlan.annual_price
        : selectedPlan.monthly_price

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-forest" /> Change plan
          </DialogTitle>
          <DialogDescription>
            {subscription?.tenant?.name ?? 'This restaurant'} will move to the selected plan at the next
            billing boundary.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Plan" htmlFor="change-plan" required error={error ?? undefined}>
            <Select
              id="change-plan"
              value={planId}
              onChange={(event) => setPlanId(event.target.value)}
              invalid={Boolean(error)}
            >
              <option value="">Select a plan</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Billing cycle" htmlFor="change-cycle" required>
            <Select
              id="change-cycle"
              value={cycle}
              onChange={(event) => setCycle(event.target.value as BillingCycle)}
            >
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
            </Select>
          </FormField>

          {price !== null ? (
            <p className="rounded-lg border border-line bg-[#FAFBF8] px-3.5 py-2.5 text-[13px] text-ink">
              {formatCurrency(price)} <span className="text-muted">/ {titleCase(cycle)}</span>
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Change plan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function CancelSubscriptionDialog({
  open,
  onOpenChange,
  subscription,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  subscription: Subscription | null
  onSubmit: (reason: string) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) setReason('')
  }, [open])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      await onSubmit(reason.trim())
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-danger">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <DialogTitle>Cancel subscription</DialogTitle>
          <DialogDescription>
            {subscription?.tenant?.name ?? 'This restaurant'} will lose access when the current period ends.
            This action is audited.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Reason" htmlFor="cancel-reason" hint="Optional, shared with the account team.">
            <Textarea
              id="cancel-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Why is this subscription being cancelled?"
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Keep subscription
            </Button>
            <Button type="submit" variant="danger" loading={busy}>
              Cancel subscription
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ExtendSubscriptionDialog({
  open,
  onOpenChange,
  subscription,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  subscription: Subscription | null
  onSubmit: (payload: ExtendSubscriptionPayload) => Promise<void>
}) {
  const [mode, setMode] = useState<'days' | 'date'>('days')
  const [days, setDays] = useState('7')
  const [endsAt, setEndsAt] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open && subscription) {
      setMode('days')
      setDays('7')
      setEndsAt(subscription.ends_at ? subscription.ends_at.slice(0, 10) : '')
      setReason('')
      setError(null)
    }
  }, [open, subscription])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (mode === 'days') {
      const parsed = Number(days)
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) {
        setError('Enter between 1 and 365 days.')
        return
      }
      setError(null)
      setBusy(true)
      try {
        await onSubmit({ days: parsed, reason: reason.trim() || undefined })
      } finally {
        setBusy(false)
      }
      return
    }

    if (!endsAt) {
      setError('Select a new end date.')
      return
    }
    setError(null)
    setBusy(true)
    try {
      await onSubmit({ ends_at: endsAt, reason: reason.trim() || undefined })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarPlus className="h-4 w-4 text-forest" /> Extend subscription
          </DialogTitle>
          <DialogDescription>
            {subscription
              ? `${subscription.tenant?.name ?? `Subscription #${subscription.id}`} · current end ${formatDate(
                  subscription.ends_at,
                )}`
              : 'Extend the active billing or grace period.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Extension method" htmlFor="extend-mode">
            <Select
              id="extend-mode"
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as 'days' | 'date')
                setError(null)
              }}
            >
              <option value="days">Add days</option>
              <option value="date">Set specific end date</option>
            </Select>
          </FormField>

          {mode === 'days' ? (
            <FormField label="Days to add" htmlFor="extend-days" required error={error ?? undefined}>
              <Input
                id="extend-days"
                type="number"
                min={1}
                max={365}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                invalid={Boolean(error)}
              />
            </FormField>
          ) : (
            <FormField label="New end date" htmlFor="extend-ends-at" required error={error ?? undefined}>
              <Input
                id="extend-ends-at"
                type="date"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                invalid={Boolean(error)}
              />
            </FormField>
          )}

          <FormField label="Reason (optional)" htmlFor="extend-reason">
            <Textarea
              id="extend-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Courtesy extension or payment grace period…"
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Extend subscription
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function SuspendSubscriptionDialog({
  open,
  onOpenChange,
  subscription,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  subscription: Subscription | null
  onSubmit: (reason: string) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setReason('')
      setError(null)
    }
  }, [open])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (reason.trim().length < 3) {
      setError('Provide a suspension reason (minimum 3 characters).')
      return
    }
    setError(null)
    setBusy(true)
    try {
      await onSubmit(reason.trim())
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-danger">
            <Ban className="h-5 w-5" />
          </div>
          <DialogTitle>Suspend subscription</DialogTitle>
          <DialogDescription>
            {subscription?.tenant?.name ?? 'This restaurant'} will be marked suspended until reactivated.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Reason" htmlFor="suspend-sub-reason" required error={error ?? undefined}>
            <Textarea
              id="suspend-sub-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Non-payment, policy breach, etc."
              invalid={Boolean(error)}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={busy}>
              Suspend subscription
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ReactivateSubscriptionDialog({
  open,
  onOpenChange,
  subscription,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  subscription: Subscription | null
  onSubmit: (reason?: string) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) setReason('')
  }, [open])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      await onSubmit(reason.trim() || undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Play className="h-4 w-4 text-[#177245]" /> Reactivate subscription
          </DialogTitle>
          <DialogDescription>
            Restore active access for {subscription?.tenant?.name ?? `Subscription #${subscription?.id}`}.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Note (optional)" htmlFor="reactivate-sub-reason">
            <Textarea
              id="reactivate-sub-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Payment verified or manual override…"
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Reactivate subscription
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
