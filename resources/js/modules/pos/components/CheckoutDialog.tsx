import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowRight, Banknote, CreditCard, Plus, Trash2, Wallet } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input, Label, Select } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/states'
import { cn, formatCurrency } from '@/lib/utils'
import { normalizeApiError } from '@/lib/api/client'
import type { Order } from '@/types'
import { posApi } from '@/modules/pos/api'
import {
  POS_PAYMENT_METHODS,
  posPaymentMethodLabel,
  type CheckoutResponse,
  type PosPaymentMethod,
} from '@/modules/pos/types'

interface CheckoutDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: Order | null
  currency: string
  canDiscount: boolean
  initialDiscount: number
  onSuccess: (response: CheckoutResponse) => void
}

interface PaymentRow {
  key: string
  method: PosPaymentMethod
  amount: string
  reference: string
  tendered: string
}

function rowKey(): string {
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function round2(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100
}

export function CheckoutDialog({
  open,
  onOpenChange,
  order,
  currency,
  canDiscount,
  initialDiscount,
  onSuccess,
}: CheckoutDialogProps) {
  const [rows, setRows] = useState<PaymentRow[]>([])
  const [discount, setDiscount] = useState('')
  const [tip, setTip] = useState('')
  const [error, setError] = useState<string | null>(null)

  const checkout = useMutation({
    mutationFn: (variables: { id: number; payments: PaymentRow[]; discountValue: number; tipValue: number }) =>
      posApi.checkout(variables.id, {
        payments: variables.payments.map((row) => ({
          method: row.method,
          amount: round2(Number(row.amount) || 0),
          ...(row.reference.trim() ? { reference: row.reference.trim() } : {}),
        })),
        ...(variables.discountValue > 0 ? { discount: variables.discountValue } : {}),
        ...(variables.tipValue > 0 ? { tip: variables.tipValue } : {}),
      }),
  })

  useEffect(() => {
    if (!open) return
    const total = Number(order?.total ?? 0)
    const paid = Number(order?.paid_amount ?? 0)
    const due = Math.max(0, total - paid - Math.max(initialDiscount, 0))
    setRows([
      {
        key: rowKey(),
        method: 'cash',
        amount: due > 0 ? due.toFixed(2) : '',
        reference: '',
        tendered: '',
      },
    ])
    setDiscount(initialDiscount > 0 ? initialDiscount.toFixed(2) : '')
    setTip('')
    setError(null)
  }, [open, order?.id, order?.total, order?.paid_amount, initialDiscount])

  const serverTotal = Number(order?.total ?? 0)
  const alreadyPaid = Number(order?.paid_amount ?? 0)
  const discountValue = Math.max(0, Math.min(Number(discount) || 0, Math.max(0, serverTotal - alreadyPaid)))
  const tipValue = Math.max(0, Number(tip) || 0)
  const due = round2(Math.max(0, serverTotal - alreadyPaid - discountValue + tipValue))

  const paid = useMemo(
    () => round2(rows.reduce((sum, row) => sum + Math.max(0, Number(row.amount) || 0), 0)),
    [rows],
  )
  const remaining = round2(due - paid)

  const updateRow = (key: string, patch: Partial<PaymentRow>) =>
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )

  const addRow = () => {
    setRows((current) => [
      ...current,
      {
        key: rowKey(),
        method: 'card',
        amount: remaining > 0 ? remaining.toFixed(2) : '',
        reference: '',
        tendered: '',
      },
    ])
  }

  const removeRow = (key: string) =>
    setRows((current) => (current.length > 1 ? current.filter((row) => row.key !== key) : current))

  const fillRow = (key: string) => {
    setRows((current) => {
      const otherPaid = current
        .filter((row) => row.key !== key)
        .reduce((sum, row) => sum + Math.max(0, Number(row.amount) || 0), 0)
      const amount = Math.max(0, round2(due - otherPaid))
      return current.map((row) =>
        row.key === key ? { ...row, amount: amount > 0 ? amount.toFixed(2) : '' } : row,
      )
    })
  }

  const handleSubmit = () => {
    setError(null)
    if (!order) {
      setError('The order is not ready yet. Close the dialog and try again.')
      return
    }
    if (paid > due + 0.005) {
      setError('Payments exceed the amount due. Adjust the split before completing.')
      return
    }
    const shortCash = rows.find((row) => {
      if (row.method !== 'cash') return false
      const tendered = Number(row.tendered)
      return tendered > 0 && tendered < Number(row.amount)
    })
    if (shortCash) {
      setError('Cash received is less than the payment amount.')
      return
    }
    const usedRows = rows.filter((row) => (Number(row.amount) || 0) > 0)
    if (due > 0 && usedRows.length === 0) {
      setError('Enter at least one payment amount.')
      return
    }

    checkout.mutate(
      { id: order.id, payments: usedRows, discountValue, tipValue },
      {
        onSuccess: (response) => {
          toast.success('Payment completed')
          onSuccess(response)
        },
        onError: (mutationError) => setError(normalizeApiError(mutationError).message),
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" className="flex max-h-[94dvh] flex-col overflow-hidden p-0">
        <div className="shrink-0 border-b border-line bg-[#FAFBF8] px-4 py-3.5 pr-12 sm:px-6 sm:py-5 sm:pr-14">
          <DialogHeader className="mb-0">
            <DialogTitle className="text-base sm:text-lg">Take payment</DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {order
                ? `${order.order_number} · ${order.type === 'dine_in' ? 'Dine-in' : order.type === 'takeaway' ? 'Takeaway' : 'Delivery'}${order.table ? ` · ${order.table.name || `Table ${order.table.number}`}` : ''}`
                : 'Preparing the order…'}
            </DialogDescription>
          </DialogHeader>
        </div>

        {!order ? (
          <div className="flex items-center justify-center py-20">
            <Spinner />
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto scrollbar-thin lg:grid-cols-[0.9fr_1.1fr]">
            {/* Order summary */}
            <div className="border-b border-line p-4 sm:p-6 lg:border-b-0 lg:border-r">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                Bill summary
              </p>
              <div className="mt-3 max-h-[210px] space-y-2 overflow-y-auto pr-1 scrollbar-thin">
                {(order.items ?? []).length ? (
                  (order.items ?? []).map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-3 text-[12px]">
                      <div className="flex min-w-0 items-start gap-2">
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.product_name}
                            className="h-9 w-9 shrink-0 rounded-md object-cover"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <p className="font-medium text-ink">
                            {item.quantity} × {item.product_name}
                          </p>
                          {item.variant_name ? (
                            <p className="text-[11px] text-muted">{item.variant_name}</p>
                          ) : null}
                          {item.modifiers.length ? (
                            <p className="text-[11px] text-muted">
                              {item.modifiers.map((modifier) => modifier.name).join(', ')}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums text-ink">
                        {formatCurrency(item.total, currency)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-[12px] text-muted">
                    {order.items_count ?? 0} item{(order.items_count ?? 0) === 1 ? '' : 's'} on
                    this bill.
                  </p>
                )}
              </div>

              <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-[12px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Subtotal</dt>
                  <dd className="tabular-nums text-ink">{formatCurrency(order.subtotal, currency)}</dd>
                </div>
                {Number(order.discount_amount) > 0 ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Order discount</dt>
                    <dd className="tabular-nums text-forest">
                      −{formatCurrency(order.discount_amount, currency)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Tax</dt>
                  <dd className="tabular-nums text-ink">{formatCurrency(order.tax_amount, currency)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Service charge</dt>
                  <dd className="tabular-nums text-ink">
                    {formatCurrency(order.service_charge, currency)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-line pt-2 text-[13px] font-semibold">
                  <dt className="text-ink">Server total</dt>
                  <dd className="tabular-nums text-ink">{formatCurrency(serverTotal, currency)}</dd>
                </div>
                {alreadyPaid > 0 ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Already paid</dt>
                    <dd className="tabular-nums text-forest">
                      −{formatCurrency(alreadyPaid, currency)}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <div className="mt-5 space-y-3 rounded-xl border border-line bg-[#FAFBF8] p-3.5">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <Label htmlFor="checkout-discount">Discount</Label>
                    {!canDiscount ? <Badge variant="neutral">No permission</Badge> : null}
                  </div>
                  <Input
                    id="checkout-discount"
                    type="number"
                    min={0}
                    step="0.01"
                    value={discount}
                    onChange={(event) => setDiscount(event.target.value)}
                    placeholder="0.00"
                    disabled={!canDiscount}
                  />
                  {!canDiscount ? (
                    <p className="mt-1 text-[10px] text-muted">
                      Requires the orders.discount permission.
                    </p>
                  ) : null}
                </div>
                <div>
                  <Label htmlFor="checkout-tip">Tip (optional)</Label>
                  <Input
                    id="checkout-tip"
                    type="number"
                    min={0}
                    step="0.01"
                    value={tip}
                    onChange={(event) => setTip(event.target.value)}
                    placeholder="0.00"
                    className="mt-1.5"
                  />
                </div>
              </div>
            </div>

            {/* Payments */}
            <div className="flex flex-col p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Payments
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addRow}
                  disabled={rows.length >= 6}
                >
                  <Plus className="h-3.5 w-3.5" /> Split payment
                </Button>
              </div>

              <div className="mt-3 space-y-2.5">
                {rows.map((row, index) => {
                  const amount = Math.max(0, Number(row.amount) || 0)
                  const tendered = Number(row.tendered) || 0
                  const change = row.method === 'cash' && tendered > 0 ? tendered - amount : 0
                  return (
                    <div
                      key={row.key}
                      className="rounded-xl border border-line bg-surface p-3 shadow-[0_1px_1px_rgba(16,42,36,0.02)]"
                    >
                      <div className="flex items-start gap-2">
                        <span className="mt-2.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-soft text-forest">
                          {row.method === 'cash' ? (
                            <Banknote className="h-3.5 w-3.5" />
                          ) : (
                            <CreditCard className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 min-[380px]:grid-cols-[1fr_110px]">
                          <Select
                            value={row.method}
                            aria-label={`Payment method ${index + 1}`}
                            onChange={(event) =>
                              updateRow(row.key, {
                                method: event.target.value as PosPaymentMethod,
                              })
                            }
                          >
                            {POS_PAYMENT_METHODS.map((method) => (
                              <option key={method.value} value={method.value}>
                                {method.label}
                              </option>
                            ))}
                          </Select>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={row.amount}
                            aria-label={`Payment amount ${index + 1}`}
                            onChange={(event) => updateRow(row.key, { amount: event.target.value })}
                            className="text-right tabular-nums"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeRow(row.key)}
                          disabled={rows.length <= 1}
                          aria-label="Remove payment row"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-red-50 hover:text-danger disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap items-end gap-2">
                        {row.method === 'cash' ? (
                          <label className="min-w-0 flex-1">
                            <span className="mb-1 block text-[10px] font-medium text-muted">
                              Cash received
                            </span>
                            <Input
                              type="number"
                              min={0}
                              step="0.01"
                              value={row.tendered}
                              onChange={(event) =>
                                updateRow(row.key, { tendered: event.target.value })
                              }
                              placeholder="Amount handed over"
                              className="h-9 tabular-nums"
                            />
                          </label>
                        ) : (
                          <label className="min-w-0 flex-1">
                            <span className="mb-1 block text-[10px] font-medium text-muted">
                              Reference (optional)
                            </span>
                            <Input
                              value={row.reference}
                              onChange={(event) =>
                                updateRow(row.key, { reference: event.target.value })
                              }
                              placeholder="Txn / approval code"
                              className="h-9"
                            />
                          </label>
                        )}
                        <div className="text-right">
                          {row.method === 'cash' && change !== 0 ? (
                            <p
                              className={cn(
                                'text-[11px] font-semibold',
                                change >= 0 ? 'text-[#177245]' : 'text-danger',
                              )}
                            >
                              {change >= 0 ? 'Change' : 'Short'} {formatCurrency(Math.abs(change), currency)}
                            </p>
                          ) : (
                            <button
                              type="button"
                              onClick={() => fillRow(row.key)}
                              className="rounded-md border border-line px-2 py-1 text-[10px] font-semibold text-muted transition-colors hover:border-forest/30 hover:text-forest"
                            >
                              Fill remaining
                            </button>
                          )}
                          <p className="mt-1 text-[10px] text-muted">
                            {posPaymentMethodLabel(row.method)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="mt-4 rounded-xl border border-forest/20 bg-soft/50 p-4">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-muted">Amount due</span>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatCurrency(due, currency)}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[12px]">
                  <span className="text-muted">Payments entered</span>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatCurrency(paid, currency)}
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between border-t border-forest/15 pt-2">
                  <span className="text-[12px] font-semibold text-ink">
                    {remaining > 0.005 ? 'Remaining' : remaining < -0.005 ? 'Overpaid' : 'Balanced'}
                  </span>
                  <span
                    className={cn(
                      'text-lg font-semibold tabular-nums',
                      Math.abs(remaining) <= 0.005
                        ? 'text-[#177245]'
                        : remaining > 0
                          ? 'text-warning'
                          : 'text-danger',
                    )}
                  >
                    {formatCurrency(Math.abs(remaining), currency)}
                  </span>
                </div>
              </div>

              {remaining > 0.005 ? (
                <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-[#FCF3E3] px-3 py-2 text-[11px] leading-snug text-[#966213]">
                  <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
                  Partial payment — the remaining balance stays unpaid on this bill.
                </p>
              ) : null}

              {error ? (
                <p className="mt-3 rounded-lg border border-danger/20 bg-red-50 px-3 py-2 text-[12px] font-medium text-danger">
                  {error}
                </p>
              ) : null}

              <div className="mt-auto flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => onOpenChange(false)}
                  disabled={checkout.isPending}
                  className="min-h-[44px]"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="accent"
                  onClick={handleSubmit}
                  loading={checkout.isPending}
                  className="min-h-[44px] min-w-[190px]"
                >
                  <Wallet className="h-4 w-4" /> Complete payment
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
