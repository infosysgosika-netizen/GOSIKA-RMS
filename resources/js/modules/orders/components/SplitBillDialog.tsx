import { useEffect, useMemo, useState } from 'react'
import { Minus, Plus, SplitSquareHorizontal } from 'lucide-react'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui'
import { useAuthStore } from '@/stores/auth-store'
import { cn, formatCurrency } from '@/lib/utils'
import type { OrderDetail, SplitOrderItemPayload } from '@/modules/orders/types'
import { ProductThumb } from '@/modules/products/components/ProductThumb'

interface SplitBillDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: OrderDetail | null
  loading?: boolean
  onConfirm: (items: SplitOrderItemPayload[]) => void
}

export function SplitBillDialog({ open, onOpenChange, order, loading = false, onConfirm }: SplitBillDialogProps) {
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const [quantities, setQuantities] = useState<Record<number, number>>({})
  const [error, setError] = useState<string | null>(null)

  const items = useMemo(() => order?.items ?? [], [order])

  useEffect(() => {
    if (open) {
      setQuantities({})
      setError(null)
    }
  }, [open])

  const setQuantity = (itemId: number, quantity: number, max: number) => {
    const next = Math.max(0, Math.min(max, quantity))
    setQuantities((current) => ({ ...current, [itemId]: next }))
    if (error) setError(null)
  }

  const selected = items
    .map((item) => ({ item, quantity: quantities[item.id] ?? 0 }))
    .filter((entry) => entry.quantity > 0)

  const selectedTotal = selected.reduce((sum, entry) => {
    const unit = Number(entry.item.total) / Math.max(1, entry.item.quantity)
    return sum + unit * entry.quantity
  }, 0)

  const selectedCount = selected.reduce((sum, entry) => sum + entry.quantity, 0)

  const submit = () => {
    if (selected.length === 0) {
      setError('Select at least one item quantity to split.')
      return
    }
    setError(null)
    onConfirm(
      selected.map((entry) => ({ item_id: entry.item.id, quantity: entry.quantity })),
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-soft text-forest">
            <SplitSquareHorizontal className="h-5 w-5" />
          </div>
          <DialogTitle>Split bill</DialogTitle>
          <DialogDescription>
            Choose the quantities to move onto a separate bill. The remaining items stay on{' '}
            {order?.order_number ?? 'this order'}.
          </DialogDescription>
        </DialogHeader>

        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line bg-[#FAFBF8] px-4 py-6 text-center text-xs text-muted">
            This order has no items to split.
          </p>
        ) : (
          <div className="max-h-[45vh] overflow-y-auto rounded-xl border border-line scrollbar-thin">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="text-center">Ordered</th>
                  <th className="text-center">Split qty</th>
                  <th className="text-right">Line total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const quantity = quantities[item.id] ?? 0
                  const unit = Number(item.total) / Math.max(1, item.quantity)
                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <ProductThumb name={item.product_name} src={item.image_url} size="sm" />
                          <div>
                            <p className="font-medium text-ink">{item.product_name}</p>
                            {item.variant_name ? <p className="text-[11px] text-muted">{item.variant_name}</p> : null}
                          </div>
                        </div>
                      </td>
                      <td className="text-center tabular-nums text-muted">{item.quantity}</td>
                      <td>
                        <div className="mx-auto flex w-[108px] items-center justify-between rounded-lg border border-line bg-surface p-0.5">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.product_name}`}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-40"
                            disabled={quantity <= 0}
                            onClick={() => setQuantity(item.id, quantity - 1, item.quantity)}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="text-xs font-semibold tabular-nums text-ink">{quantity}</span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.product_name}`}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-40"
                            disabled={quantity >= item.quantity}
                            onClick={() => setQuantity(item.id, quantity + 1, item.quantity)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="text-right text-xs tabular-nums text-muted">
                        {formatCurrency(unit * quantity, currency)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-[#FAFBF8] px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-muted">
            <Badge variant={selectedCount > 0 ? 'forest' : 'outline'}>{selectedCount} items selected</Badge>
            <span>Includes item tax and modifiers.</span>
          </div>
          <p className="text-sm font-semibold tabular-nums text-ink">
            Split total <span className={cn('ml-1 text-base', selectedTotal > 0 ? 'text-forest' : 'text-muted')}>
              {formatCurrency(selectedTotal, currency)}
            </span>
          </p>
        </div>

        {error ? <p className="mt-2 text-xs font-medium text-danger">{error}</p> : null}

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button loading={loading} onClick={submit} disabled={items.length === 0}>
            <SplitSquareHorizontal className="h-4 w-4" /> Create split bill
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
