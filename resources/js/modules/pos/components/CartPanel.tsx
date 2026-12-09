import { useMemo, useState } from 'react'
import {
  Bike,
  ChevronDown,
  ChevronUp,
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
  paying?: boolean
  compact?: boolean
  onClose?: () => void
}

const ORDER_TYPES: Array<{ value: OrderType; label: string; icon: typeof UtensilsCrossed }> = [
  { value: 'dine_in', label: 'Dine-in', icon: UtensilsCrossed },
  { value: 'takeaway', label: 'Takeaway', icon: ShoppingBag },
  { value: 'delivery', label: 'Delivery', icon: Bike },
]

function QuantityStepper({
  quantity,
  compact,
  onChange,
}: {
  quantity: number
  compact?: boolean
  onChange: (quantity: number) => void
}) {
  return (
    <div className="flex items-center rounded-lg border border-line bg-surface">
      <button
        type="button"
        onClick={() => onChange(quantity - 1)}
        disabled={quantity <= 1}
        aria-label="Decrease quantity"
        className={cn(
          'flex items-center justify-center text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-35',
          compact ? 'h-9 w-9' : 'h-11 w-11',
        )}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span
        className={cn(
          'text-center text-[13px] font-semibold tabular-nums text-ink',
          compact ? 'w-6' : 'w-8',
        )}
      >
        {quantity}
      </span>
      <button
        type="button"
        onClick={() => onChange(quantity + 1)}
        disabled={quantity >= 99}
        aria-label="Increase quantity"
        className={cn(
          'flex items-center justify-center text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-35',
          compact ? 'h-9 w-9' : 'h-11 w-11',
        )}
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
  paying,
  compact = false,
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
  const [breakdownExpanded, setBreakdownExpanded] = useState(false)

  const totals = useMemo(
    () => calculateTotals(items, discount, serviceChargeRate, taxInclusive),
    [items, discount, serviceChargeRate, taxInclusive],
  )
  const isEmpty = items.length === 0
  const dineInNeedsTable = orderType === 'dine_in' && !tableId
  const busy = Boolean(holding || paying)
  const disabled = isEmpty || !canCreate || busy

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div
        className={cn(
          'flex shrink-0 items-center justify-between gap-2 border-b border-line',
          compact ? 'px-3 py-2' : 'px-4 py-3',
        )}
      >
        <div className="min-w-0">
          <h2 className={cn('font-semibold text-ink', compact ? 'text-[13px]' : 'text-[15px]')}>
            Current order
          </h2>
          <p className="truncate text-[11px] text-muted">
            {currentOrderNumber
              ? `Draft ${currentOrderNumber}`
              : `${totals.itemCount} item${totals.itemCount === 1 ? '' : 's'} in cart`}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Badge variant="forest" className={compact ? 'text-[10px]' : 'hidden sm:inline-flex'}>
            {formatCurrency(totals.total, currency)}
          </Badge>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-canvas hover:text-ink"
              aria-label="Close cart"
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>
      </div>

      <div
        className={cn(
          'min-h-0 flex-1 overflow-y-auto scrollbar-thin',
          compact ? 'space-y-2.5 px-3 py-2.5' : 'space-y-4 px-4 py-4',
        )}
      >
        {/* Order type */}
        <section>
          {!compact ? (
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Order type
            </p>
          ) : null}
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
                    'flex flex-col items-center justify-center gap-0.5 rounded-lg px-1 font-semibold transition-colors',
                    compact ? 'min-h-[38px] py-1 text-[10px]' : 'min-h-[44px] py-1.5 text-[11px]',
                    active
                      ? 'bg-surface text-forest shadow-sm ring-1 ring-line'
                      : 'text-muted hover:bg-surface/70 hover:text-ink',
                  )}
                >
                  <Icon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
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
                'flex w-full items-center gap-2.5 rounded-xl border text-left transition-colors',
                compact ? 'min-h-[42px] px-2.5 py-1.5' : 'min-h-[52px] px-3.5 py-2.5',
                tableId
                  ? 'border-forest/25 bg-soft/50 hover:bg-soft'
                  : 'border-dashed border-line bg-[#FAFBF8] hover:border-forest/30 hover:bg-canvas',
              )}
            >
              <span
                className={cn(
                  'flex shrink-0 items-center justify-center rounded-lg bg-surface text-forest shadow-sm',
                  compact ? 'h-7 w-7' : 'h-9 w-9',
                )}
              >
                <LayoutGrid className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                {!compact ? (
                  <span className="block text-[11px] font-medium uppercase tracking-[0.06em] text-muted">
                    Dine-in table
                  </span>
                ) : null}
                <span
                  className={cn(
                    'block truncate font-semibold text-ink',
                    compact ? 'text-[12px]' : 'text-[13px]',
                  )}
                >
                  {tableId ? tableLabel || `Table #${tableId}` : 'Select a table'}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
            </button>
            {dineInNeedsTable ? (
              <p className="mt-1 text-[11px] font-medium text-accent-600">
                Select a table before paying or holding.
              </p>
            ) : null}
          </section>
        ) : (
          <section
            className={cn(
              'grid gap-2',
              compact ? 'grid-cols-1' : 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2',
            )}
          >
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                Customer name
              </span>
              <Input
                value={customerName}
                onChange={(event) => setCustomer(event.target.value, customerPhone)}
                placeholder="Full name"
                autoComplete="off"
                className={compact ? 'h-9 text-xs' : undefined}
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
                className={compact ? 'h-9 text-xs' : undefined}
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
                className="inline-flex min-h-[32px] items-center px-1.5 text-[11px] font-semibold text-danger hover:underline"
              >
                Clear
              </button>
            ) : null}
          </div>

          {isEmpty ? (
            <div
              className={cn(
                'rounded-xl border border-dashed border-line bg-[#FAFBF8] text-center',
                compact ? 'px-3 py-5' : 'px-5 py-9',
              )}
            >
              <div
                className={cn(
                  'mx-auto flex items-center justify-center rounded-full bg-soft text-forest',
                  compact ? 'mb-2 h-9 w-9' : 'mb-3 h-11 w-11',
                )}
              >
                <ShoppingCart className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
              </div>
              <p className="text-[13px] font-semibold text-ink">Cart is empty</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                Tap any menu product to add items to this order.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => {
                const lineTotal = item.unitPrice * item.quantity
                return (
                  <li
                    key={item.key}
                    className={cn(
                      'rounded-xl border border-line bg-surface shadow-[0_1px_1px_rgba(16,42,36,0.02)]',
                      compact ? 'p-2.5' : 'p-3',
                    )}
                  >
                    <div className="flex items-start gap-2">
                      {!compact ? (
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
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            'font-semibold leading-snug text-ink',
                            compact ? 'text-[12px]' : 'text-[13px]',
                          )}
                        >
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
                        className={cn(
                          'flex shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-red-50 hover:text-danger',
                          compact ? 'h-8 w-8' : 'h-10 w-10',
                        )}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <QuantityStepper
                        quantity={item.quantity}
                        compact={compact}
                        onChange={(quantity) => updateQuantity(item.key, quantity)}
                      />
                      <div className="min-w-0 text-right">
                        <p className="truncate text-[10px] text-muted">
                          {formatCurrency(item.unitPrice, currency)} each
                        </p>
                        <p
                          className={cn(
                            'truncate font-semibold tabular-nums text-ink',
                            compact ? 'text-[12px]' : 'text-[13px]',
                          )}
                        >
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
                        className="mt-1 inline-flex min-h-[32px] items-center gap-1 text-[11px] font-semibold text-muted transition-colors hover:text-forest"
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
                    'min-h-[30px] rounded px-2.5 py-1 text-[11px] font-semibold transition-colors',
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
                    'min-h-[30px] rounded px-2.5 py-1 text-[11px] font-semibold transition-colors',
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
              <div className="relative min-w-0 flex-1">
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
                  className={cn('pr-7', compact ? 'h-9' : 'h-10')}
                  disabled={isEmpty}
                  aria-label="Discount value"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-muted">
                  {discount.type === 'percent' ? '%' : ''}
                </span>
              </div>
              <span className="shrink-0 text-right text-[12px] font-semibold tabular-nums text-forest">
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
            className={cn('text-[13px]', compact ? 'min-h-[48px]' : 'min-h-[64px]')}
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
      <div
        className={cn(
          'shrink-0 border-t border-line bg-surface',
          compact
            ? 'px-3 pb-2.5 pt-2'
            : 'px-4 pb-4 pt-3',
          onClose && 'pb-[max(1rem,env(safe-area-inset-bottom))]',
        )}
      >
        {compact ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setBreakdownExpanded((v) => !v)}
                aria-expanded={breakdownExpanded}
                className="inline-flex min-h-[28px] items-center gap-1 text-[11px] font-medium text-muted hover:text-ink"
              >
                <span>Breakdown</span>
                {breakdownExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              <div className="text-right">
                <span className="mr-1.5 text-[11px] font-medium text-muted">Total</span>
                <span className="text-base font-bold tabular-nums text-ink">
                  {formatCurrency(totals.total, currency)}
                </span>
              </div>
            </div>
            {breakdownExpanded ? (
              <dl className="mt-1.5 space-y-1 border-t border-line pt-1.5 text-[11px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Subtotal</dt>
                  <dd className="tabular-nums text-ink">{formatCurrency(totals.subtotal, currency)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Discount</dt>
                  <dd className="tabular-nums text-forest">−{formatCurrency(totals.discount, currency)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Tax (est.)</dt>
                  <dd className="tabular-nums text-ink">{formatCurrency(totals.tax, currency)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Service</dt>
                  <dd className="tabular-nums text-ink">{formatCurrency(totals.serviceCharge, currency)}</dd>
                </div>
              </dl>
            ) : null}
          </>
        ) : (
          <>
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
          </>
        )}

        <div className={cn('grid grid-cols-[1fr_auto_auto] gap-1.5', compact ? 'mt-2' : 'mt-3 gap-2')}>
          <Button
            variant="secondary"
            onClick={onHold}
            loading={holding}
            disabled={disabled}
            className={compact ? 'h-9 px-2.5 text-xs' : 'min-h-[44px]'}
            title="Hold order (F4)"
          >
            <Pause className="h-3.5 w-3.5" /> {compact ? 'Hold' : 'Hold order'}
          </Button>
          <Button
            variant="secondary"
            onClick={onClear}
            disabled={isEmpty || busy}
            className={compact ? 'h-9 w-9 p-0' : 'h-11 w-11 p-0'}
            aria-label="Clear cart"
            title="Clear cart"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="secondary"
                className={compact ? 'h-9 w-9 p-0' : 'h-11 w-11 p-0'}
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
              <DropdownMenuItem variant="danger" onSelect={onClear} disabled={isEmpty || busy}>
                <Trash2 className="h-4 w-4" /> Clear cart
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <Button
          variant="accent"
          size={compact ? 'md' : 'lg'}
          onClick={onCheckout}
          loading={paying}
          disabled={disabled}
          className={cn(
            'w-full justify-between',
            compact ? 'mt-1.5 h-10 px-3 text-[13px]' : 'mt-2 h-12 text-[15px]',
          )}
        >
          <span className="inline-flex items-center gap-2">
            <Wallet className="h-4 w-4" /> Pay now
          </span>
          <span className="flex items-center gap-2 tabular-nums">
            {formatCurrency(totals.total, currency)}
            {!compact ? (
              <kbd className="hidden rounded border border-white/25 bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold sm:inline">
                F9
              </kbd>
            ) : null}
          </span>
        </Button>
      </div>
    </div>
  )
}
