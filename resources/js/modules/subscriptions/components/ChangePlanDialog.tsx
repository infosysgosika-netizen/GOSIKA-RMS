import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Select } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { submitEpayForm } from '@/lib/esewa'
import { formatCurrency } from '@/lib/utils'
import type { SubscriptionPlan } from '@/types'
import { billingApi } from '../api'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  plans: SubscriptionPlan[]
  currentPlanId?: number | null
}

export function ChangePlanDialog({ open, onOpenChange, plans, currentPlanId }: Props) {
  const queryClient = useQueryClient()
  const [planId, setPlanId] = useState<string>('')
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly')

  useEffect(() => {
    if (open) {
      setPlanId(currentPlanId ? String(currentPlanId) : plans[0]?.id ? String(plans[0].id) : '')
      setCycle('monthly')
    }
  }, [open, currentPlanId, plans])

  const mutation = useMutation({
    mutationFn: () => billingApi.changePlan({ plan_id: Number(planId), billing_cycle: cycle }),
    onSuccess: (result) => {
      if (result.payment) {
        toast.success(`Invoice ${result.invoice.invoice_number} created. Redirecting to eSewa.`)
        submitEpayForm(result.payment.form_url, result.payment.fields)
        return
      }
      toast.success('Plan change requested')
      queryClient.invalidateQueries({ queryKey: ['billing'] })
      onOpenChange(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const selected = plans.find((p) => String(p.id) === planId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change subscription plan</DialogTitle>
          <DialogDescription>Select a plan and billing cycle. Pricing and limits are provided by the billing service.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <label className="field">
            <span className="field-label">Plan</span>
            <Select value={planId} onChange={(e) => setPlanId(e.target.value)}>
              <option value="" disabled>Select a plan</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>{plan.name}</option>
              ))}
            </Select>
          </label>
          <label className="field">
            <span className="field-label">Billing cycle</span>
            <Select value={cycle} onChange={(e) => setCycle(e.target.value as 'monthly' | 'annual')}>
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
            </Select>
          </label>
          {selected ? (
            <div className="rounded-lg border border-line bg-[#FBFCFA] p-3 text-sm">
              <p className="font-medium text-ink">{selected.name}</p>
              <p className="text-muted">
                {cycle === 'monthly' ? formatCurrency(selected.monthly_price, 'NPR') : formatCurrency(selected.annual_price, 'NPR')} / {cycle}
              </p>
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
          <Button onClick={() => mutation.mutate()} loading={mutation.isPending} disabled={!planId}>Change plan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
