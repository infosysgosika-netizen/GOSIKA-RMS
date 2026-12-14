import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import { ProrationSummaryCard } from '@/components/billing'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Select,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { submitEpayForm } from '@/lib/esewa'
import { formatCurrency } from '@/lib/utils'
import type { SubscriptionPlan } from '@/types'
import { billingApi } from '../api'
import type { PlanChangePreview } from '../types'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  plans: SubscriptionPlan[]
  currentPlanId?: number | null
  currency?: string
  initialPlanId?: number | null
  initialCycle?: 'monthly' | 'annual'
}

export function ChangePlanDialog({
  open,
  onOpenChange,
  plans,
  currentPlanId,
  currency,
  initialPlanId,
  initialCycle = 'monthly',
}: Props) {
  const queryClient = useQueryClient()
  const [step, setStep] = useState<'select' | 'confirm'>('select')
  const [planId, setPlanId] = useState<string>('')
  const [cycle, setCycle] = useState<'monthly' | 'annual'>(initialCycle)
  const [preview, setPreview] = useState<PlanChangePreview | null>(null)

  useEffect(() => {
    if (open) {
      const defaultId = initialPlanId ?? currentPlanId ?? plans[0]?.id ?? null
      setPlanId(defaultId ? String(defaultId) : '')
      setCycle(initialCycle)
      setStep('select')
      setPreview(null)
    }
  }, [open, initialPlanId, initialCycle, currentPlanId, plans])

  const previewMutation = useMutation({
    mutationFn: () =>
      billingApi.previewPlanChange({
        plan_id: Number(planId),
        billing_cycle: cycle,
      }),
    onSuccess: (data) => {
      setPreview(data)
      setStep('confirm')
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const confirmMutation = useMutation({
    mutationFn: () =>
      billingApi.changePlan({
        plan_id: Number(planId),
        billing_cycle: cycle,
      }),
    onSuccess: (result) => {
      if (result.payment) {
        toast.success(`Invoice ${result.invoice.invoice_number} created. Redirecting to eSewa.`)
        submitEpayForm(result.payment.form_url, result.payment.fields)
        return
      }
      toast.success('Subscription plan updated.')
      queryClient.invalidateQueries({ queryKey: ['billing'] })
      onOpenChange(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const selected = plans.find((p) => String(p.id) === planId)
  const displayCurrency = preview?.currency ?? currency

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={step === 'confirm' ? 'max-w-lg' : undefined}>
        <DialogHeader>
          <DialogTitle>
            {step === 'select' ? 'Change subscription plan' : 'Review plan change'}
          </DialogTitle>
          <DialogDescription>
            {step === 'select'
              ? 'Select a plan and billing cycle to preview proration and effective dates.'
              : 'Review the proration breakdown and warnings before confirming your plan change.'}
          </DialogDescription>
        </DialogHeader>

        {step === 'select' ? (
          <div className="space-y-4">
            <label className="field">
              <span className="field-label">Plan</span>
              <Select value={planId} onChange={(e) => setPlanId(e.target.value)}>
                <option value="" disabled>
                  Select a plan
                </option>
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name}
                    {currentPlanId === plan.id ? ' (Current)' : ''}
                  </option>
                ))}
              </Select>
            </label>

            <label className="field">
              <span className="field-label">Billing cycle</span>
              <Select
                value={cycle}
                onChange={(e) => setCycle(e.target.value as 'monthly' | 'annual')}
              >
                <option value="monthly">Monthly</option>
                <option value="annual">Annual</option>
              </Select>
            </label>

            {selected ? (
              <div className="rounded-lg border border-line bg-[#FBFCFA] p-3 text-sm">
                <p className="font-medium text-ink">{selected.name}</p>
                <p className="text-muted">
                  {cycle === 'monthly'
                    ? formatCurrency(selected.monthly_price, displayCurrency)
                    : formatCurrency(selected.annual_price, displayCurrency)}{' '}
                  / {cycle}
                </p>
              </div>
            ) : null}
          </div>
        ) : preview ? (
          <ProrationSummaryCard preview={preview} currency={displayCurrency} />
        ) : null}

        <DialogFooter>
          {step === 'select' ? (
            <>
              <Button
                variant="secondary"
                onClick={() => onOpenChange(false)}
                disabled={previewMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                onClick={() => previewMutation.mutate()}
                loading={previewMutation.isPending}
                disabled={!planId}
              >
                Preview change <ArrowRight className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                onClick={() => setStep('select')}
                disabled={confirmMutation.isPending}
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              <Button
                onClick={() => confirmMutation.mutate()}
                loading={confirmMutation.isPending}
              >
                {preview?.requires_payment ? 'Confirm & Pay' : 'Confirm change'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
