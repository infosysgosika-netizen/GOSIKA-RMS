import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Banknote, FilePlus2, Plus, ReceiptText, Trash2 } from 'lucide-react'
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
import { formatCurrency, titleCase, todayISO } from '@/lib/utils'
import { platformApi } from '../api'
import type {
  CreditNotePayload,
  ManualInvoicePayload,
  OfflinePaymentPayload,
  PlatformInvoice,
} from '../types'

interface LineItemForm {
  description: string
  quantity: string
  unit_price: string
}

const OFFLINE_METHODS = ['bank_transfer', 'cash', 'esewa', 'khalti', 'fonepay', 'card', 'other']
const INVOICE_TYPES = ['manual', 'subscription', 'addon', 'adjustment', 'setup']

export function CreateManualInvoiceDialog({
  open,
  onOpenChange,
  defaultTenantId,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultTenantId?: number
  onSubmit: (payload: ManualInvoicePayload) => Promise<void>
}) {
  const restaurants = useQuery({
    queryKey: ['platform', 'restaurants', 'select-list'],
    queryFn: () => platformApi.listRestaurants({ per_page: 100 }),
    enabled: open,
  })
  const plans = useQuery({
    queryKey: ['platform', 'plans'],
    queryFn: platformApi.listPlans,
    enabled: open,
  })
  const settings = useQuery({
    queryKey: ['platform', 'settings'],
    queryFn: platformApi.getSettings,
    enabled: open,
  })

  const [tenantId, setTenantId] = useState('')
  const [planId, setPlanId] = useState('')
  const [type, setType] = useState('manual')
  const [dueAt, setDueAt] = useState('')
  const [discountAmount, setDiscountAmount] = useState('0')
  const [taxPercent, setTaxPercent] = useState('13')
  const [notes, setNotes] = useState('')
  const [terms, setTerms] = useState('')
  const [items, setItems] = useState<LineItemForm[]>([
    { description: '', quantity: '1', unit_price: '' },
  ])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setTenantId(defaultTenantId ? String(defaultTenantId) : '')
    setPlanId('')
    setType('manual')
    const defaultTermsDays = settings.data?.payments?.payment_terms_days ?? 7
    const due = new Date()
    due.setDate(due.getDate() + defaultTermsDays)
    setDueAt(due.toISOString().slice(0, 10))
    setDiscountAmount('0')
    setTaxPercent(String(settings.data?.payments?.tax_percent ?? 13))
    setNotes('')
    setTerms(settings.data?.payments?.invoice_terms ?? '')
    setItems([{ description: '', quantity: '1', unit_price: '' }])
    setErrors({})
  }, [open, defaultTenantId, settings.data])

  const totals = useMemo(() => {
    const rawSubtotal = items.reduce((sum, item) => {
      const qty = Number(item.quantity || 0)
      const price = Number(item.unit_price || 0)
      if (!Number.isFinite(qty) || !Number.isFinite(price)) return sum
      return sum + qty * price
    }, 0)
    const discount = Math.max(0, Number(discountAmount || 0))
    const subtotal = Math.max(0, rawSubtotal - discount)
    const taxRate = Math.min(100, Math.max(0, Number(taxPercent || 0)))
    const taxAmount = subtotal * (taxRate / 100)
    const total = Math.max(0, subtotal + taxAmount)
    return { rawSubtotal, discount, subtotal, taxAmount, total }
  }, [items, discountAmount, taxPercent])

  const updateItem = (index: number, patch: Partial<LineItemForm>) => {
    setItems((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)))
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (!tenantId) next.tenant_id = 'Select a restaurant'
    if (items.length === 0) next.items = 'Add at least one line item'

    const parsedItems: ManualInvoicePayload['items'] = []
    items.forEach((item, idx) => {
      const desc = item.description.trim()
      const qty = Number(item.quantity)
      const unitPrice = Number(item.unit_price)
      if (!desc) next[`item-${idx}-description`] = 'Required'
      if (!Number.isFinite(qty) || qty <= 0) next[`item-${idx}-quantity`] = 'Must be > 0'
      if (item.unit_price === '' || !Number.isFinite(unitPrice)) next[`item-${idx}-price`] = 'Required'
      if (desc && Number.isFinite(qty) && qty > 0 && item.unit_price !== '' && Number.isFinite(unitPrice)) {
        parsedItems.push({
          description: desc,
          quantity: qty,
          unit_price: unitPrice,
          item_type: type,
        })
      }
    })

    const discount = Number(discountAmount || 0)
    const tax = Number(taxPercent || 0)
    if (!Number.isFinite(discount) || discount < 0) next.discount = 'Enter 0 or higher'
    if (!Number.isFinite(tax) || tax < 0 || tax > 100) next.tax = 'Enter 0–100'

    setErrors(next)
    if (Object.keys(next).length > 0) return

    setBusy(true)
    try {
      await onSubmit({
        tenant_id: Number(tenantId),
        subscription_plan_id: planId ? Number(planId) : null,
        type,
        due_at: dueAt || undefined,
        discount_amount: discount,
        tax_percent: tax,
        notes: notes.trim() || undefined,
        terms: terms.trim() || undefined,
        items: parsedItems,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FilePlus2 className="h-4 w-4 text-forest" /> Create manual invoice
          </DialogTitle>
          <DialogDescription>
            Issue an itemized invoice directly to a restaurant workspace.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Restaurant" htmlFor="inv-tenant" required error={errors.tenant_id}>
              <Select
                id="inv-tenant"
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                invalid={Boolean(errors.tenant_id)}
              >
                <option value="">Select restaurant</option>
                {(restaurants.data?.data ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Invoice type" htmlFor="inv-type">
              <Select id="inv-type" value={type} onChange={(e) => setType(e.target.value)}>
                {INVOICE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {titleCase(t)}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Linked plan (optional)" htmlFor="inv-plan">
              <Select id="inv-plan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
                <option value="">None</option>
                {(plans.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="rounded-xl border border-line">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <p className="text-[13px] font-semibold text-ink">Line items</p>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  setItems((prev) => [...prev, { description: '', quantity: '1', unit_price: '' }])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add item
              </Button>
            </div>

            <div className="space-y-2.5 p-3">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid gap-2 rounded-lg border border-line bg-[#FAFBF8] p-2.5 sm:grid-cols-[1fr_90px_130px_auto]"
                >
                  <div>
                    <Input
                      aria-label={`Item ${idx + 1} description`}
                      placeholder="Description (e.g. Onboarding & setup)"
                      value={item.description}
                      onChange={(e) => updateItem(idx, { description: e.target.value })}
                      invalid={Boolean(errors[`item-${idx}-description`])}
                    />
                    {errors[`item-${idx}-description`] ? (
                      <p className="mt-1 text-[11px] text-danger">{errors[`item-${idx}-description`]}</p>
                    ) : null}
                  </div>
                  <div>
                    <Input
                      aria-label={`Item ${idx + 1} quantity`}
                      type="number"
                      min={0.01}
                      step="0.01"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                      invalid={Boolean(errors[`item-${idx}-quantity`])}
                    />
                  </div>
                  <div>
                    <Input
                      aria-label={`Item ${idx + 1} unit price`}
                      type="number"
                      step="0.01"
                      placeholder="Unit price"
                      value={item.unit_price}
                      onChange={(e) => updateItem(idx, { unit_price: e.target.value })}
                      invalid={Boolean(errors[`item-${idx}-price`])}
                    />
                  </div>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={items.length <= 1}
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`Remove item ${idx + 1}`}
                  >
                    <Trash2 className="h-4 w-4 text-danger" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Due date" htmlFor="inv-due">
              <Input
                id="inv-due"
                type="date"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </FormField>
            <FormField label="Discount (NPR)" htmlFor="inv-discount" error={errors.discount}>
              <Input
                id="inv-discount"
                type="number"
                min={0}
                step="0.01"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                invalid={Boolean(errors.discount)}
              />
            </FormField>
            <FormField label="Tax %" htmlFor="inv-tax" error={errors.tax}>
              <Input
                id="inv-tax"
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                invalid={Boolean(errors.tax)}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Notes (optional)" htmlFor="inv-notes">
              <Textarea
                id="inv-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Internal or customer-facing note…"
                className="min-h-[68px]"
              />
            </FormField>
            <FormField label="Terms (optional)" htmlFor="inv-terms">
              <Textarea
                id="inv-terms"
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                placeholder="Payment terms…"
                className="min-h-[68px]"
              />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-[#FAFBF8] px-4 py-3 text-xs">
            <div className="space-x-4 text-muted">
              <span>Subtotal: <strong className="text-ink">{formatCurrency(totals.subtotal)}</strong></span>
              <span>Tax: <strong className="text-ink">{formatCurrency(totals.taxAmount)}</strong></span>
            </div>
            <div className="text-sm font-semibold text-ink">
              Total: <span className="text-forest">{formatCurrency(totals.total)}</span>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Create invoice
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function RecordOfflinePaymentDialog({
  open,
  onOpenChange,
  invoice,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoice: Pick<PlatformInvoice, 'id' | 'invoice_number' | 'number' | 'balance_due' | 'currency' | 'tenant'> | null
  onSubmit: (payload: OfflinePaymentPayload) => Promise<void>
}) {
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('bank_transfer')
  const [reference, setReference] = useState('')
  const [paymentDate, setPaymentDate] = useState(todayISO())
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open && invoice) {
      setAmount(String(invoice.balance_due ?? 0))
      setMethod('bank_transfer')
      setReference('')
      setPaymentDate(todayISO())
      setNotes('')
      setErrors({})
    }
  }, [open, invoice])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!invoice) return
    const next: Record<string, string> = {}
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) {
      next.amount = 'Enter an amount greater than zero'
    } else if (value > Number(invoice.balance_due ?? 0)) {
      next.amount = `Cannot exceed balance due (${formatCurrency(invoice.balance_due, invoice.currency)})`
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setBusy(true)
    try {
      await onSubmit({
        amount: value,
        method,
        gateway: 'offline',
        gateway_reference: reference.trim() || undefined,
        payment_date: paymentDate || undefined,
        notes: notes.trim() || undefined,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-forest" /> Record offline payment
          </DialogTitle>
          <DialogDescription>
            {invoice
              ? `${invoice.invoice_number || invoice.number || `#${invoice.id}`} · Balance due ${formatCurrency(
                  invoice.balance_due,
                  invoice.currency,
                )}`
              : 'Record a bank transfer, cash, or manual payment against this invoice.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Amount" htmlFor="offline-amount" required error={errors.amount}>
              <Input
                id="offline-amount"
                type="number"
                min={0.01}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                invalid={Boolean(errors.amount)}
              />
            </FormField>
            <FormField label="Method" htmlFor="offline-method" required>
              <Select id="offline-method" value={method} onChange={(e) => setMethod(e.target.value)}>
                {OFFLINE_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {titleCase(m)}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Payment date" htmlFor="offline-date">
              <Input
                id="offline-date"
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
              />
            </FormField>
            <FormField label="Reference / receipt #" htmlFor="offline-ref">
              <Input
                id="offline-ref"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="UTR / deposit slip #"
              />
            </FormField>
          </div>

          <FormField label="Notes" htmlFor="offline-notes">
            <Textarea
              id="offline-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional verification details…"
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Record payment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function CancelInvoiceDialog({
  open,
  onOpenChange,
  invoiceNumber,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoiceNumber: string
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
      setError('Provide a cancellation reason (minimum 3 characters).')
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
            <AlertTriangle className="h-5 w-5" />
          </div>
          <DialogTitle>Cancel invoice {invoiceNumber}?</DialogTitle>
          <DialogDescription>
            Cancelled invoices have their balance zeroed and cannot be paid. This action is audited.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Reason" htmlFor="cancel-inv-reason" required error={error ?? undefined}>
            <Textarea
              id="cancel-inv-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why is this invoice being cancelled?"
              invalid={Boolean(error)}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Keep invoice
            </Button>
            <Button type="submit" variant="danger" loading={busy}>
              Cancel invoice
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function IssueCreditNoteDialog({
  open,
  onOpenChange,
  invoice,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoice: Pick<PlatformInvoice, 'id' | 'invoice_number' | 'number' | 'total' | 'currency'> | null
  onSubmit: (payload: CreditNotePayload) => Promise<void>
}) {
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open && invoice) {
      setAmount(String(invoice.total ?? 0))
      setReason('')
      setErrors({})
    }
  }, [open, invoice])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!invoice) return
    const next: Record<string, string> = {}
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) {
      next.amount = 'Enter a credit amount greater than zero'
    } else if (value > Number(invoice.total ?? 0)) {
      next.amount = `Cannot exceed invoice total (${formatCurrency(invoice.total, invoice.currency)})`
    }
    if (reason.trim().length < 3) {
      next.reason = 'Provide a reason for this credit note'
    }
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
            <ReceiptText className="h-4 w-4 text-forest" /> Issue credit note
          </DialogTitle>
          <DialogDescription>
            {invoice
              ? `Apply a credit adjustment against ${invoice.invoice_number || invoice.number || `#${invoice.id}`}.`
              : 'Issue a credit note for this invoice.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Credit amount" htmlFor="cn-amount" required error={errors.amount}>
            <Input
              id="cn-amount"
              type="number"
              min={0.01}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              invalid={Boolean(errors.amount)}
            />
          </FormField>
          <FormField label="Reason" htmlFor="cn-reason" required error={errors.reason}>
            <Textarea
              id="cn-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Billing adjustment or service credit reason…"
              invalid={Boolean(errors.reason)}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Issue credit note
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
