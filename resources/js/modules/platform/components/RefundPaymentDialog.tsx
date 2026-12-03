import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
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
import { Input, Textarea } from '@/components/ui/input'
import { formatCurrency } from '@/lib/utils'
import type { PlatformPayment, RefundPayload } from '../types'

export function RefundPaymentDialog({
  open,
  onOpenChange,
  payment,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  payment: PlatformPayment | null
  onSubmit: (payload: RefundPayload) => Promise<void>
}) {
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open && payment) {
      setAmount(String(payment.amount))
      setReason('')
      setErrors({})
    }
  }, [open, payment])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!payment) return
    const next: Record<string, string> = {}
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) next.amount = 'Enter a refund amount greater than zero'
    else if (value > payment.amount) next.amount = `Refund cannot exceed ${formatCurrency(payment.amount)}`
    if (reason.trim().length < 3) next.reason = 'Provide a reason for this refund'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setBusy(true)
    try {
      await onSubmit({ amount: value, reason: reason.trim() })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-forest" /> Refund payment
          </DialogTitle>
          <DialogDescription>
            {payment
              ? `${payment.tenant?.name ?? 'Restaurant'} · ${payment.reference} · paid ${formatCurrency(
                  payment.amount,
                  payment.currency,
                )}`
              : 'Issue a full or partial refund for this payment.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Refund amount" htmlFor="refund-amount" required error={errors.amount}>
            <Input
              id="refund-amount"
              type="number"
              min={0}
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              invalid={Boolean(errors.amount)}
            />
          </FormField>
          <FormField label="Reason" htmlFor="refund-reason" required error={errors.reason}>
            <Textarea
              id="refund-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Reason for the refund…"
              invalid={Boolean(errors.reason)}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={busy}>
              Issue refund
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
