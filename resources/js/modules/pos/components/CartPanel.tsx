import { useState } from 'react'
import {
  Bike,
  ChevronDown,
  Info,
  LayoutGrid,
  Minus,
  MoreHorizontal,
  Pause,
  Plus,
  Printer,
  ReceiptText,
  ShoppingBag,
  ShoppingCart,
  StickyNote,
  Trash2,
  UserRound,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input, Textarea } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn, formatCurrency } from '@/lib/utils'
import type { OrderType } from '@/types'
import { calculateTotals, usePosCart } from '@/modules/pos/store'

interface CartPanelProps {
  currency: string
  serviceChargeRate: number
  taxInclusive: boolean
  canCreate: boolean
  canDiscount: boolean
  onCheckout: () => void
  onHold: () => void
  onClear: () => void
  onPrintLast: () => void
  onOpenHeld: () => void
  onOpenBills: () => void
  onOpenTablePicker: () => void
  heldCount: number
  openBillsCount: number
  holding?: boolean
  onClose?: () => void
}

const ORDER_TYPES: Array<{ value: OrderType; label: string; icon: typeof UtensilsCrossed }> = [
  { value: 'dine_in', label: 'Dine-in', icon: UtensilsCrossed },
  { value: 'takeaway', label: 'Takeaway', icon: ShoppingBag },
  { value: 'delivery', label: 'Delivery', icon: Bike },
]

function QuantityStepper({
  quantity,
  onChange,
}: {
  quantity: number
  onChange: (quantity: number) => void
}) {
  return (
    <div className="flex items-center rounded-lg border border-line bg-surface">
      <button
        type="button"
        onClick={() => onChange(quantity - 1)}
        disabled={quantity <= 1}
        aria-label="Decrease quantity"
        className="flex h-10 w-10 items-center justify-center text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-35"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="w-8 text-center text-[13px] font-semibold text-ink">{quantity}</span>
      <button
        type="button"
        onClick={() => onChange(quantity + 1)}
        disabled={quantity >= 99}
        aria-label="Increase quantity"
        className="flex h-10 w-10 items-center justify-center text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-35"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function CartPanel({
  currency,
  serviceChargeRate,
  taxInclusive,
  canCreate,
  canDiscount,
  onCheckout,
  onHold,
  onClear,
  onPrintLast,
  onOpenHeld,
  onOpenBills,
  onOpenTablePicker,
  heldCount,
  openBillsCount,
  holding,
  onClose,
}: CartPanelProps) {
  const orderType = usePosCart((state) => state.orderType)
  const tableId = usePosCart((state) => state.tableId)
  const tableLabel = usePosCart((state) => state.tableLabel)
  const customerName = usePosCart((state) => state.customerName)
  const customerPhone = usePosCart((state) => state.customerPhone)
  const items = usePosCart((state) => state.items)
  const notes = usePosCart((state) => state.notes)
  const discount = usePosCart((state) => state.discount)
  const currentOrderNumber = usePosCart((state) => state.currentOrderNumber)
  const lastReceipt = usePosCart((state) => state.lastReceipt)

  const setOrderType = usePosCart((state) => state.setOrderType)
  const setCustomer = usePosCart((state) => state.setCustomer)
  const updateQuantity = usePosCart((state) => state.updateQuantity)
  const removeItem = usePosCart((state) => state.removeItem)
  const setItemNote = usePosCart((state) => state.setItemNote)
  const setDiscount = usePosCart((state) => state.setDiscount)
  const setOrderNotes = usePosCart((state) => state.setOrderNotes)

  const [noteKey, setNoteKey] = useState<string | null>(null)
  const totals = calculateTotals(items, discount, serviceChargeRate, taxInclusive)
  const isEmpty = items.length === 0
  const dineInNeedsTable = orderType === 'dine_in' && !tableId
  const disabled = isEmpty || !canCreate

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink">Current order</h2>
          <p className="truncate text-[11px] text-muted">
            {currentOrderNumber
              ? `Draft ${currentOrderNumber}`
              : `${totals.itemCount} item${totals.itemCount === 1 ? '' : 's'} in cart`}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Badge variant="forest" className="hidden sm:inline-flex">
            {formatCurrency(totals.total, currency)}
          </Badge>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-canvas hover:text-ink"
              aria-label="Close cart"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 scrollbar-thin">
        {/* Order type */}
        <section>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            Order type
          </p>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-[#FAFBF8] p-1">
            {ORDER_TYPES.map((type) => {
              const Icon = type.icon
              const active = orderType === type.value
              return (
                <button
                  key={type.value}
                  type="button"
                  onClick={() => setOrderType(type.value)}
                  aria-pressed={active}
                  className={cn(
                    'flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-semibold transition-colors',
                    active
                      ? 'bg-surface text-forest shadow-sm ring-1 ring-line'
                      : 'text-muted hover:bg-surface/70 hover:text-ink',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {type.label}
                </button>
              )
            })}
          </div>
        </section>

        {/* Table / customer */}
        {orderType === 'dine_in' ? (
          <section>
            <button
              type="button"
              onClick={onOpenTablePicker}
              className={cn(
                'flex min-h-[52px] w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors',
                tableId
                  ? 'border-forest/25 bg-soft/50 hover:bg-soft'
                  : 'border-dashed border-line bg-[#FAFBF8] hover:border-forest/30 hover:bg-canvas',
              )}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface text-forest shadow-sm">
                <LayoutGrid className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-medium uppercase tracking-[0.06em] text-muted">
                  Dine-in table
                </span>
                <span className="block truncate text-[13px] font-semibold text-ink">
                  {tableId ? tableLabel || `Table #${tableId}` : 'Select a table'}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
            </button>
            {dineInNeedsTable ? (
              <p className="mt-1.5 text-[11px] font-medium text-accent-600">
                A table is required before paying or holding a dine-in bill.
              </p>
            ) : null}
          </section>
        ) : (
          <section className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                Customer name
              </span>
              <Input
                value={customerName}
                onChange={(event) => setCustomer(event.target.value, customerPhone)}
                placeholder="Full name"
                autoComplete="off"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                Phone
              </span>
              <Input
                value={customerPhone}
                onChange={(event) => setCustomer(customerName, event.target.value)}
                placeholder="98XXXXXXXX"
                inputMode="tel"
                autoComplete="off"
              />
            </label>
          </section>
        )}

        {/* Items */}
        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Items
            </p>
            {!isEmpty ? (
              <button
                type="button"
                onClick={onClear}
                className="text-[11px] font-semibold text-danger hover:underline"
              >
                Clear
              </button>
            ) : null}
          </div>

          {isEmpty ? (
            <div className="rounded-xl border border-dashed border-line bg-[#FAFBF8] px-5 py-9 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-soft text-forest">
                <ShoppingCart className="h-5 w-5" />
              </div>
              <p className="text-[13px] font-semibold text-ink">Cart is empty</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                Tap a product on the left to start a new order.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => {
                const lineTotal = item.unitPrice * item.quantity
                return (
                  <li
                    key={item.key}
                    className="rounded-xl border border-line bg-surface p-3 shadow-[0_1px_1px_rgba(16,42,36,0.02)]"
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-soft text-forest">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.productName}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <UtensilsCrossed className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold leading-snug text-ink">
                          {item.productName}
                        </p>
                        {item.variantName ? (
                          <p className="text-[11px] text-muted">{item.variantName}</p>
                        ) : null}
                        {item.modifiers.length ? (
                          <p className="mt-0.5 text-[11px] leading-snug text-muted">
                            {item.modifiers.map((modifier) => modifier.name).join(', ')}
                          </p>
                        ) : null}
                        {item.notes ? (
                          <p className="mt-1 inline-flex items-start gap-1 rounded bg-accent-50 px-1.5 py-0.5 text-[10px] font-medium text-accent-700">
                            <StickyNote className="mt-px h-2.5 w-2.5 shrink-0" />
                            {item.notes}
                          </p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.key)}
                        aria-label={`Remove ${item.productName}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-red-50 hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <QuantityStepper
                        quantity={item.quantity}
                        onChange={(quantity) => updateQuantity(item.key, quantity)}
                      />
                      <div className="text-right">
                        <p className="text-[10px] text-muted">
                          {formatCurrency(item.unitPrice, currency)} each
                        </p>
                        <p className="text-[13px] font-semibold text-ink">
                          {formatCurrency(lineTotal, currency)}
                        </p>
                      </div>
                    </div>

                    {noteKey === item.key ? (
                      <div className="mt-2">
                        <Input
                          autoFocus
                          value={item.notes ?? ''}
                          onChange={(event) => setItemNote(item.key, event.target.value)}
                          onBlur={() => setNoteKey(null)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') setNoteKey(null)
                          }}
                          placeholder="Kitchen note for this item…"
                          className="h-9 text-[12px]"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setNoteKey(item.key)}
                        className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-muted transition-colors hover:text-forest"
                      >
                        <StickyNote className="h-3 w-3" />
                        {item.notes ? 'Edit note' : 'Add note'}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Discount + order note */}
        <section className="rounded-xl border border-line bg-[#FAFBF8] p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Discount
            </p>
            {!canDiscount ? (
              <Badge variant="neutral">No permission</Badge>
            ) : (
              <div className="flex rounded-md border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setDiscount('amount', discount.value)}
                  className={cn(
                    'rounded px-2 py-1 text-[10px] font-semibold transition-colors',
                    discount.type === 'amount'
                      ? 'bg-soft text-forest'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  Rs.
                </button>
                <button
                  type="button"
                  onClick={() => setDiscount('percent', discount.value)}
                  className={cn(
                    'rounded px-2 py-1 text-[10px] font-semibold transition-colors',
                    discount.type === 'percent'
                      ? 'bg-soft text-forest'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  %
                </button>
              </div>
            )}
          </div>
          {canDiscount ? (
            <div className="mt-2 flex items-center gap-2">
              <div className="relative flex-1">
                <Input
                  type="number"
                  min={0}
                  max={discount.type === 'percent' ? 100 : undefined}
                  step="0.01"
                  value={discount.value || ''}
                  onChange={(event) =>
                    setDiscount(discount.type, Number(event.target.value) || 0)
                  }
                  placeholder="0.00"
                  className="h-10 pr-7"
                  disabled={isEmpty}
                  aria-label="Discount value"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-muted">
                  {discount.type === 'percent' ? '%' : ''}
                </span>
              </div>
              <span className="w-24 text-right text-[12px] font-semibold text-forest">
                −{formatCurrency(totals.discount, currency)}
              </span>
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Discounts need the <span className="font-semibold text-ink">orders.discount</span>{' '}
              permission. The cart will be charged at full price.
            </p>
          )}
        </section>

        <section>
          <label
            htmlFor="order-notes"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted"
          >
            Order note
          </label>
          <Textarea
            id="order-notes"
            value={notes}
            onChange={(event) => setOrderNotes(event.target.value)}
            placeholder="Notes for the kitchen or the whole bill…"
            className="min-h-[64px] text-[13px]"
          />
        </section>

        {!canCreate ? (
          <div className="rounded-xl border border-accent/30 bg-accent-50 px-3.5 py-3 text-[12px] leading-relaxed text-accent-700">
            You need the <span className="font-semibold">orders.create</span> permission to add
            items, hold bills or take payments.
          </div>
        ) : null}
      </div>

      {/* Totals + actions */}
      <div className="shrink-0 border-t border-line bg-surface px-4 pb-4 pt-3">
        <dl className="space-y-1.5 text-[12px]">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">Subtotal</dt>
            <dd className="font-medium tabular-nums text-ink">
              {formatCurrency(totals.subtotal, currency)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">
              Discount
              {discount.type === 'percent' && discount.value > 0
                ? ` (${discount.value}%)`
                : ''}
            </dt>
            <dd className="font-medium tabular-nums text-forest">
              −{formatCurrency(totals.discount, currency)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">Tax (estimated)</dt>
            <dd className="font-medium tabular-nums text-ink">
              {formatCurrency(totals.tax, currency)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">
              Service charge
              {serviceChargeRate > 0 ? ` (${serviceChargeRate}%)` : ''}
            </dt>
            <dd className="font-medium tabular-nums text-ink">
              {formatCurrency(totals.serviceCharge, currency)}
            </dd>
          </div>
          <div className="flex items-end justify-between gap-3 border-t border-line pt-2">
            <dt className="text-[13px] font-semibold text-ink">Total estimate</dt>
            <dd className="text-xl font-semibold leading-none tracking-[-0.02em] text-ink">
              {formatCurrency(totals.total, currency)}
            </dd>
          </div>
        </dl>
        <p className="mt-1.5 flex items-start gap-1 text-[10px] leading-snug text-muted">
          <Info className="mt-px h-3 w-3 shrink-0" />
          Estimate only — tax, service charge and discounts are recalculated by the server at
          checkout.
        </p>

        <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
          <Button
            variant="secondary"
            onClick={onHold}
            loading={holding}
            disabled={disabled}
            className="min-h-[44px]"
            title="Hold order (F4)"
          >
            <Pause className="h-4 w-4" /> Hold order
          </Button>
          <Button
            variant="secondary"
            onClick={onClear}
            disabled={isEmpty}
            className="h-11 w-11 p-0"
            aria-label="Clear cart"
            title="Clear cart"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="secondary"
                className="h-11 w-11 p-0"
                aria-label="More cart actions"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Register</DropdownMenuLabel>
              <DropdownMenuItem onSelect={onPrintLast} disabled={!lastReceipt}>
                <Printer className="h-4 w-4" /> Print last receipt
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onOpenHeld}>
                <Pause className="h-4 w-4" /> Held orders
                <DropdownMenuShortcut>{heldCount}</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onOpenBills}>
                <ReceiptText className="h-4 w-4" /> Open bills
                <DropdownMenuShortcut>{openBillsCount}</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="danger" onSelect={onClear} disabled={isEmpty}>
                <Trash2 className="h-4 w-4" /> Clear cart
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <Button
          variant="accent"
          size="lg"
          onClick={onCheckout}
          disabled={disabled}
          className="mt-2 h-12 w-full justify-between text-[15px]"
        >
          <span className="inline-flex items-center gap-2">
            <Wallet className="h-4 w-4" /> Pay now
          </span>
          <span className="flex items-center gap-2">
            {formatCurrency(totals.total, currency)}
            <kbd className="hidden rounded border border-white/25 bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold sm:inline">
              F9
            </kbd>
          </span>
        </Button>
      </div>
    </div>
  )
}
