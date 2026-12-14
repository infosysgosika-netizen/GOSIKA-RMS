import { useState } from 'react'
import { CreditCard } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
} from '@/components/ui'
import { formatCurrency } from '@/lib/utils'
import { PAYMENT_METHODS, type PaymentMethod } from '@/modules/payments/types'

interface RecordOrderPaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  orderNumber?: string
  balanceDue: number
  currency: string
  loading?: boolean
  onConfirm: (payload: { method: PaymentMethod; amount: number; reference?: string }) => void
}

export function RecordOrderPaymentDialog({
  open,
  onOpenChange,
  orderNumber,
  balanceDue,
  currency,
  loading = false,
  onConfirm,
}: RecordOrderPaymentDialogProps) {
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [amount, setAmount] = useState(balanceDue > 0 ? String(balanceDue) : '')
  const [reference, setReference] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setMethod('cash')
      setAmount(balanceDue > 0 ? String(balanceDue) : '')
      setReference('')
      setError(null)
    }
    onOpenChange(nextOpen)
  }

  const submit = () => {
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid payment amount.')
      return
    }
    if (parsedAmount > balanceDue + 0.009) {
      setError(`Payment cannot exceed the ${formatCurrency(balanceDue, currency)} balance.`)
      return
    }
    setError(null)
    onConfirm({
      method,
      amount: parsedAmount,
      reference: reference.trim() || undefined,
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-soft text-forest">
            <CreditCard className="h-5 w-5" />
          </div>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>
            Record a settlement for {orderNumber ? `order ${orderNumber}` : 'this order'}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <FormField label="Payment method" required>
            <Select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Amount" required error={error ?? undefined}>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              invalid={Boolean(error)}
              onChange={(event) => {
                setAmount(event.target.value)
                if (error) setError(null)
              }}
            />
          </FormField>

          <FormField label="Reference" hint="Optional gateway or bank reference">
            <Input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="e.g. ESW-123456"
            />
          </FormField>
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => handleOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button loading={loading} onClick={submit}>
            Record payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
