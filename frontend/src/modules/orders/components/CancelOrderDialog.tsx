import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Textarea,
} from '@/components/ui'

interface CancelOrderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  orderNumber?: string
  loading?: boolean
  onConfirm: (reason: string) => void
}

export function CancelOrderDialog({
  open,
  onOpenChange,
  orderNumber,
  loading = false,
  onConfirm,
}: CancelOrderDialogProps) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setReason('')
      setError(null)
    }
  }, [open])

  const submit = () => {
    const trimmed = reason.trim()
    if (trimmed.length < 3) {
      setError('Add a short reason (at least 3 characters).')
      return
    }
    setError(null)
    onConfirm(trimmed)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-danger">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <DialogTitle>Cancel {orderNumber ? `order ${orderNumber}` : 'order'}?</DialogTitle>
          <DialogDescription>
            Cancelling releases the table and notifies the kitchen. This action is recorded with your name
            and cannot be undone.
          </DialogDescription>
        </DialogHeader>

        <FormField
          label="Reason for cancellation"
          required
          error={error ?? undefined}
          hint="Visible to managers and in the order audit trail."
        >
          <Textarea
            rows={3}
            autoFocus
            value={reason}
            invalid={Boolean(error)}
            onChange={(event) => {
              setReason(event.target.value)
              if (error) setError(null)
            }}
            placeholder="e.g. Guest left before ordering"
          />
        </FormField>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={loading}>
            Keep order
          </Button>
          <Button variant="danger" loading={loading} onClick={submit}>
            Cancel order
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
