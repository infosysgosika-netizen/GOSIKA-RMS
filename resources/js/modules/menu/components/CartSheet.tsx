import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Bike,
  Check,
  CreditCard,
  Mail,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  User,
  Utensils,
  Wallet,
} from 'lucide-react'
import { Button, FormField, Input } from '@/components/ui'
import { cn, formatCurrency } from '@/lib/utils'
import type {
  CartItem,
  CustomerDetails,
  OrderingSettings,
  PublicOrderType,
} from '@/modules/menu/types'
import { cartSubtotal } from './cart'
import { BottomSheet } from './BottomSheet'

export interface CartCheckoutPayload {
  customer: CustomerDetails
  type: PublicOrderType
  notes: string
  paymentMethod: string
}

interface CartSheetProps {
  open: boolean
  items: CartItem[]
  currency: string
  settings: OrderingSettings
  hasTable: boolean
  tableLabel: string | null
  tableInvalid: boolean
  submitting: boolean
  submitError: string | null
  onClose: () => void
  onUpdateQuantity: (key: string, delta: number) => void
  onRemove: (key: string) => void
  onClear: () => void
  onSubmit: (payload: CartCheckoutPayload) => void
}

type CheckoutForm = {
  name: string
  phone: string
  email: string
}

const TYPE_ICONS = {
  dine_in: Utensils,
  takeaway: ShoppingBag,
  delivery: Bike,
} as const

export function CartSheet({
  open,
  items,
  currency,
  settings,
  hasTable,
  tableLabel,
  tableInvalid,
  submitting,
  submitError,
  onClose,
  onUpdateQuantity,
  onRemove,
  onClear,
  onSubmit,
}: CartSheetProps) {
  const [type, setType] = useState<PublicOrderType>(hasTable ? 'dine_in' : 'takeaway')
  const [paymentMethod, setPaymentMethod] = useState(
    settings.paymentMethods[0]?.value ?? 'cash',
  )
  const [notes, setNotes] = useState('')

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(2, 'Enter the name for this order')
          .max(80, 'Name is too long'),
        phone: settings.requirePhone
          ? z
              .string()
              .trim()
              .min(7, 'Enter a valid phone number')
              .max(20, 'Phone number is too long')
              .regex(/^[0-9+\-()\s]+$/, 'Enter a valid phone number')
          : z
              .string()
              .trim()
              .max(20, 'Phone number is too long')
              .refine(
                (value) => !value || /^[0-9+\-()\s]{7,20}$/.test(value),
                'Enter a valid phone number',
              ),
        email: z
          .string()
          .trim()
          .refine((value) => !value || z.string().email().safeParse(value).success, 'Enter a valid email address'),
      }),
    [settings.requirePhone],
  )

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CheckoutForm>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', phone: '', email: '' },
  })

  const availableTypes = useMemo(() => {
    if (hasTable && !tableInvalid && settings.allowDineIn) {
      return [{ value: 'dine_in' as PublicOrderType, label: 'Dine-in' }]
    }
    const options: Array<{ value: PublicOrderType; label: string }> = []
    if (settings.allowTakeaway) options.push({ value: 'takeaway', label: 'Takeaway' })
    if (settings.allowDelivery) options.push({ value: 'delivery', label: 'Delivery' })
    if (!options.length) options.push({ value: 'takeaway', label: 'Takeaway' })
    return options
  }, [hasTable, tableInvalid, settings.allowDineIn, settings.allowTakeaway, settings.allowDelivery])

  useEffect(() => {
    if (!open) return
    setType(availableTypes[0]?.value ?? 'takeaway')
    setPaymentMethod((current) =>
      settings.paymentMethods.some((method) => method.value === current)
        ? current
        : settings.paymentMethods[0]?.value ?? 'cash',
    )
  }, [open, availableTypes, settings.paymentMethods])

  const subtotal = cartSubtotal(items)
  const belowMinimum = settings.minOrder !== null && subtotal < settings.minOrder

  const submit = handleSubmit((values) => {
    if (!items.length) return
    onSubmit({
      customer: { name: values.name.trim(), phone: values.phone.trim(), email: values.email.trim() },
      type,
      notes: notes.trim(),
      paymentMethod,
    })
  })

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Your order"
      description={
        hasTable && !tableInvalid && tableLabel
          ? `Table ${tableLabel} · ${items.length} line${items.length === 1 ? '' : 's'}`
          : `${items.length} line${items.length === 1 ? '' : 's'} in your bag`
      }
      footer={
        items.length ? (
          <div className="space-y-2.5">
            {submitError ? (
              <p className="rounded-lg bg-[#FBEAE8] px-3 py-2 text-xs font-medium text-[#B03A2E]">
                {submitError}
              </p>
            ) : null}
            {belowMinimum && settings.minOrder !== null ? (
              <p className="rounded-lg bg-[#FCF3E3] px-3 py-2 text-xs font-medium text-[#966213]">
                Minimum order is {formatCurrency(settings.minOrder, currency)}.
              </p>
            ) : null}
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#6B746E]">Subtotal</span>
              <span className="font-mono text-base font-semibold tabular-nums text-[#24352C]">
                {formatCurrency(subtotal, currency)}
              </span>
            </div>
            <Button
              type="submit"
              form="cart-checkout-form"
              loading={submitting}
              disabled={!items.length || belowMinimum}
              className="h-12 w-full rounded-xl bg-forest text-[15px] font-semibold text-white hover:bg-forest-800"
            >
              Place order · {formatCurrency(subtotal, currency)}
            </Button>
            <p className="text-center text-[10px] leading-relaxed text-[#A1988B]">
              Final total (including tax and charges) is confirmed by the restaurant.
            </p>
          </div>
        ) : null
      }
    >
      {items.length ? (
        <form id="cart-checkout-form" onSubmit={submit} noValidate className="space-y-5">
          {tableInvalid ? (
            <div className="rounded-xl border border-[#E6C48D] bg-[#FCF3E3] px-3.5 py-3 text-[12px] leading-relaxed text-[#8A5A10]">
              This table link is invalid or expired. You can still order for takeaway or
              delivery below.
            </div>
          ) : null}

          <section className="space-y-2">
            {items.map((item) => (
              <div
                key={item.key}
                className="flex gap-3 rounded-2xl border border-[#E8E0D2] bg-white px-3 py-3"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#EDE6D9]">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#A99C87]">
                      <Utensils className="h-5 w-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-[#24352C]">
                        {item.productName}
                      </p>
                      {item.variantName ? (
                        <p className="text-[11px] text-[#8A8378]">{item.variantName}</p>
                      ) : null}
                      {item.modifiers.length ? (
                        <p className="text-[11px] leading-snug text-[#8A8378]">
                          {item.modifiers.map((modifier) => modifier.name).join(' · ')}
                        </p>
                      ) : null}
                      {item.notes ? (
                        <p className="mt-0.5 text-[11px] italic text-[#9A5B16]">{item.notes}</p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(item.key)}
                      aria-label={`Remove ${item.productName}`}
                      className="rounded-md p-1 text-[#B0A797] transition-colors hover:bg-[#FBEAE8] hover:text-[#B03A2E]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex h-8 items-center rounded-lg border border-[#E4DCCD] bg-[#FFFCF6]">
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.key, -1)}
                        disabled={item.quantity <= 1}
                        aria-label={`Decrease ${item.productName} quantity`}
                        className="flex h-8 w-8 items-center justify-center text-[#24352C] disabled:opacity-35"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center font-mono text-xs font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.key, 1)}
                        aria-label={`Increase ${item.productName} quantity`}
                        className="flex h-8 w-8 items-center justify-center text-[#24352C]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="font-mono text-[13px] font-semibold tabular-nums text-[#24352C]">
                      {formatCurrency(item.unitPrice * item.quantity, currency)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClear}
                className="text-[11px] font-medium text-[#9A8C74] underline-offset-2 hover:text-[#B03A2E] hover:underline"
              >
                Clear bag
              </button>
            </div>
          </section>

          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A8378]">
              Order type
            </h3>
            <div className="mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${availableTypes.length}, minmax(0, 1fr))` }}>
              {availableTypes.map((option) => {
                const Icon = TYPE_ICONS[option.value]
                const selected = type === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setType(option.value)}
                    className={cn(
                      'flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-[13px] font-semibold transition-colors',
                      selected
                        ? 'border-forest bg-forest text-white'
                        : 'border-[#E4DCCD] bg-white text-[#4A554E] hover:border-forest/30',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {option.label}
                  </button>
                )
              })}
            </div>
            {hasTable && !tableInvalid && tableLabel ? (
              <p className="mt-2 text-[11px] text-[#8A8378]">
                Sending to table {tableLabel}. Your server will confirm the order.
              </p>
            ) : null}
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <FormField label="Your name" htmlFor="customer-name" required error={errors.name?.message}>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1988B]" />
                <Input
                  id="customer-name"
                  autoComplete="name"
                  placeholder="Anisha"
                  className="h-11 border-[#E4DCCD] bg-white pl-9"
                  invalid={Boolean(errors.name)}
                  {...register('name')}
                />
              </div>
            </FormField>
            <FormField
              label="Phone"
              htmlFor="customer-phone"
              required={settings.requirePhone}
              error={errors.phone?.message}
              hint={settings.requirePhone ? undefined : 'Optional, for order updates'}
            >
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1988B]" />
                <Input
                  id="customer-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="98XXXXXXXX"
                  className="h-11 border-[#E4DCCD] bg-white pl-9"
                  invalid={Boolean(errors.phone)}
                  {...register('phone')}
                />
              </div>
            </FormField>
            <FormField
              label="Email"
              htmlFor="customer-email"
              error={errors.email?.message}
              hint="Optional, for an emailed receipt when your order is complete"
            >
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1988B]" />
                <Input
                  id="customer-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="h-11 border-[#E4DCCD] bg-white pl-9"
                  invalid={Boolean(errors.email)}
                  {...register('email')}
                />
              </div>
            </FormField>
          </section>

          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A8378]">
              Preferred payment
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {settings.paymentMethods.map((method) => {
                const selected = paymentMethod === method.value
                return (
                  <button
                    key={method.value}
                    type="button"
                    onClick={() => setPaymentMethod(method.value)}
                    className={cn(
                      'flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[12px] font-semibold transition-colors',
                      selected
                        ? 'border-forest bg-forest-50 text-[#24352C]'
                        : 'border-[#E4DCCD] bg-white text-[#6B746E] hover:border-forest/30',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-4 w-4 items-center justify-center rounded-full border',
                        selected ? 'border-forest bg-forest text-white' : 'border-[#C9BFAC]',
                      )}
                    >
                      {selected ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                    </span>
                    {method.value === 'card' ? (
                      <CreditCard className="h-3.5 w-3.5" />
                    ) : (
                      <Wallet className="h-3.5 w-3.5" />
                    )}
                    {method.label}
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-[#A1988B]">
              {paymentMethod === 'esewa'
                ? 'You will be redirected to eSewa. The order remains unpaid until the restaurant account confirms payment.'
                : 'This is a payment preference only. Payment is collected by restaurant staff, and your order remains unpaid until then.'}
            </p>
          </section>

          <section>
            <label
              htmlFor="order-notes"
              className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A8378]"
            >
              Order notes
            </label>
            <textarea
              id="order-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={2}
              maxLength={300}
              placeholder="Anything the kitchen or server should know?"
              className="mt-2 w-full resize-none rounded-xl border border-[#E4DCCD] bg-white px-3.5 py-2.5 text-sm text-[#24352C] placeholder:text-[#A1988B] focus:border-forest/50 focus:outline-none focus:ring-2 focus:ring-forest/15"
            />
          </section>

          <div className="rounded-xl bg-[#F5F1E7] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#7E7769]">
            {settings.taxRate > 0
              ? settings.taxInclusive
                ? `Menu prices include ${settings.taxRate}% tax.`
                : `${settings.taxRate}% tax is added when the restaurant confirms your order.`
              : 'The restaurant confirms final pricing when accepting your order.'}
            {settings.serviceChargeRate > 0
              ? ` A ${settings.serviceChargeRate}% service charge may apply.`
              : ''}
          </div>
        </form>
      ) : (
        <div className="py-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#F1EBDD] text-[#A1988B]">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-[#24352C]">Your bag is empty</p>
          <p className="mt-1 text-xs text-[#8A8378]">
            Add a few dishes from the menu to get started.
          </p>
          <Button
            onClick={onClose}
            className="mt-4 rounded-xl bg-forest text-white hover:bg-forest-800"
          >
            Browse the menu
          </Button>
        </div>
      )}
    </BottomSheet>
  )
}
