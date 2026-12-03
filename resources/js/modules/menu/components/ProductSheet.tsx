import { useEffect, useMemo, useState } from 'react'
import { Check, Minus, Plus, UtensilsCrossed } from 'lucide-react'
import { Button } from '@/components/ui'
import { cn, formatCurrency } from '@/lib/utils'
import type { CartDraft, MenuModifierGroup, MenuProduct } from '@/modules/menu/types'
import { BottomSheet } from './BottomSheet'

interface ProductSheetProps {
  open: boolean
  product: MenuProduct | null
  currency: string
  onClose: () => void
  onAdd: (draft: CartDraft) => void
}

function defaultSelections(product: MenuProduct): Record<number, number[]> {
  const selections: Record<number, number[]> = {}
  product.modifiers.forEach((group) => {
    const defaults = group.options
      .filter((option) => option.is_default && option.is_available)
      .map((option) => option.id)
    if (defaults.length) {
      selections[group.id] = group.type === 'single' ? defaults.slice(0, 1) : defaults
    }
  })
  return selections
}

function defaultVariantId(product: MenuProduct): number | null {
  const preferred =
    product.variants.find((variant) => variant.is_default && variant.is_available) ??
    product.variants.find((variant) => variant.is_available) ??
    product.variants[0]
  return preferred ? preferred.id : null
}

function groupMinimum(group: MenuModifierGroup): number {
  return Math.max(group.is_required ? 1 : 0, group.min_select)
}

export function ProductSheet({ open, product, currency, onClose, onAdd }: ProductSheetProps) {
  const [variantId, setVariantId] = useState<number | null>(null)
  const [selections, setSelections] = useState<Record<number, number[]>>({})
  const [quantity, setQuantity] = useState(1)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !product) return
    setVariantId(defaultVariantId(product))
    setSelections(defaultSelections(product))
    setQuantity(1)
    setNotes('')
    setError(null)
  }, [open, product])

  const variant = useMemo(
    () => product?.variants.find((entry) => entry.id === variantId) ?? null,
    [product, variantId],
  )

  const selectedModifiers = useMemo(() => {
    if (!product) return []
    return product.modifiers.flatMap((group) =>
      group.options.filter((option) => (selections[group.id] ?? []).includes(option.id)),
    )
  }, [product, selections])

  const unitPrice =
    (variant?.price ?? product?.price ?? 0) +
    selectedModifiers.reduce((total, option) => total + option.price, 0)

  if (!product) return null

  const unavailable = !product.is_available || (variant ? !variant.is_available : false)

  const toggleOption = (group: MenuModifierGroup, optionId: number, available: boolean) => {
    if (!available) return
    setSelections((previous) => {
      const current = previous[group.id] ?? []
      if (group.type === 'single') {
        return { ...previous, [group.id]: [optionId] }
      }
      if (current.includes(optionId)) {
        return { ...previous, [group.id]: current.filter((id) => id !== optionId) }
      }
      const max = group.max_select ?? group.options.length
      if (current.length >= max) return previous
      return { ...previous, [group.id]: [...current, optionId] }
    })
    setError(null)
  }

  const handleAdd = () => {
    if (unavailable) return
    for (const group of product.modifiers) {
      const selected = selections[group.id] ?? []
      const minimum = groupMinimum(group)
      if (selected.length < minimum) {
        setError(`Choose ${group.name} before adding this item.`)
        return
      }
      const maximum = group.max_select ?? group.options.length
      if (selected.length > maximum) {
        setError(`Choose up to ${maximum} options for ${group.name}.`)
        return
      }
    }

    onAdd({
      productId: product.id,
      productName: product.name,
      imageUrl: product.image_url,
      variantId: variant?.id ?? null,
      variantName: variant?.name ?? null,
      unitPrice,
      quantity,
      notes: notes.trim(),
      modifiers: selectedModifiers.map((option) => ({
        id: option.id,
        name: option.name,
        price: option.price,
      })),
    })
    onClose()
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={product.name}
      description={product.preparation_time ? `Typically ready in ${product.preparation_time} min` : undefined}
      footer={
        <div className="flex items-center gap-3">
          <div className="flex h-11 items-center rounded-xl border border-[#E0D6C4] bg-white">
            <button
              type="button"
              onClick={() => setQuantity((value) => Math.max(1, value - 1))}
              disabled={quantity <= 1}
              aria-label="Decrease quantity"
              className="flex h-11 w-10 items-center justify-center text-[#24352C] disabled:opacity-35"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-7 text-center font-mono text-sm font-semibold tabular-nums text-[#24352C]">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((value) => Math.min(30, value + 1))}
              aria-label="Increase quantity"
              className="flex h-11 w-10 items-center justify-center text-[#24352C]"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <Button
            onClick={handleAdd}
            disabled={unavailable}
            className="h-11 flex-1 rounded-xl bg-forest text-[14px] font-semibold text-white hover:bg-forest-800"
          >
            {unavailable ? 'Currently unavailable' : `Add · ${formatCurrency(unitPrice * quantity, currency)}`}
          </Button>
        </div>
      }
    >
      <div className="relative -mx-1 mb-4 overflow-hidden rounded-2xl bg-[#E9E2D4]">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            className="h-48 w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-40 w-full items-center justify-center bg-gradient-to-br from-[#E8DDC8] to-[#D7CBB4] text-[#9A8C74]">
            <UtensilsCrossed className="h-10 w-10" />
          </div>
        )}
        {unavailable ? (
          <span className="absolute left-3 top-3 rounded-full bg-[#7A2E26] px-2.5 py-1 text-[11px] font-semibold text-white">
            Sold out
          </span>
        ) : null}
      </div>

      <div className="flex items-baseline justify-between gap-3">
        <p className="text-lg font-semibold text-[#24352C]">
          {formatCurrency(unitPrice, currency)}
        </p>
        {product.variants.length ? (
          <p className="text-[11px] text-[#8A8378]">Price updates with options</p>
        ) : null}
      </div>
      {product.description ? (
        <p className="mt-2 text-[13px] leading-relaxed text-[#6B746E]">{product.description}</p>
      ) : null}

      {product.variants.length ? (
        <section className="mt-5">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A8378]">
            Choose a variant
          </h3>
          <div className="mt-2 grid gap-2">
            {product.variants.map((entry) => {
              const selected = entry.id === variantId
              return (
                <button
                  key={entry.id}
                  type="button"
                  disabled={!entry.is_available}
                  onClick={() => {
                    setVariantId(entry.id)
                    setError(null)
                  }}
                  className={cn(
                    'flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors',
                    selected
                      ? 'border-forest bg-forest-50'
                      : 'border-[#E4DCCD] bg-white hover:border-forest/30',
                    !entry.is_available && 'cursor-not-allowed opacity-45',
                  )}
                >
                  <span className="flex items-center gap-2 text-sm font-medium text-[#24352C]">
                    <span
                      className={cn(
                        'flex h-4 w-4 items-center justify-center rounded-full border',
                        selected ? 'border-forest bg-forest text-white' : 'border-[#C9BFAC]',
                      )}
                    >
                      {selected ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                    </span>
                    {entry.name}
                    {!entry.is_available ? (
                      <span className="text-[10px] uppercase text-[#9A8C74]">Sold out</span>
                    ) : null}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[#6B746E]">
                    {formatCurrency(entry.price, currency)}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      ) : null}

      {product.modifiers.map((group) => {
        const selectedIds = selections[group.id] ?? []
        const minimum = groupMinimum(group)
        return (
          <section key={group.id} className="mt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A8378]">
                {group.name}
                {minimum > 0 ? (
                  <span className="rounded bg-[#F3E3CC] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#9A5B16]">
                    Required
                  </span>
                ) : null}
              </h3>
              <p className="text-[10px] text-[#A1988B]">
                {group.type === 'single'
                  ? 'Choose one'
                  : `Choose up to ${group.max_select ?? group.options.length}`}
              </p>
            </div>
            <div className="mt-2 grid gap-2">
              {group.options.map((option) => {
                const selected = selectedIds.includes(option.id)
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={!option.is_available}
                    onClick={() => toggleOption(group, option.id, option.is_available)}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors',
                      selected
                        ? 'border-forest bg-forest-50'
                        : 'border-[#E4DCCD] bg-white hover:border-forest/30',
                      !option.is_available && 'cursor-not-allowed opacity-45',
                    )}
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-[#24352C]">
                      <span
                        className={cn(
                          'flex h-4 w-4 items-center justify-center border',
                          group.type === 'single' ? 'rounded-full' : 'rounded',
                          selected ? 'border-forest bg-forest text-white' : 'border-[#C9BFAC]',
                        )}
                      >
                        {selected ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                      </span>
                      {option.name}
                    </span>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-[#6B746E]">
                      {option.price > 0 ? `+ ${formatCurrency(option.price, currency)}` : 'Included'}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}

      <section className="mt-5">
        <label
          htmlFor="product-notes"
          className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A8378]"
        >
          Special instructions
        </label>
        <textarea
          id="product-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Allergies, spice level, no onions…"
          rows={2}
          maxLength={200}
          className="mt-2 w-full resize-none rounded-xl border border-[#E4DCCD] bg-white px-3.5 py-2.5 text-sm text-[#24352C] placeholder:text-[#A1988B] focus:border-forest/50 focus:outline-none focus:ring-2 focus:ring-forest/15"
        />
      </section>

      {error ? (
        <p className="mt-3 rounded-lg bg-[#FBEAE8] px-3 py-2 text-xs font-medium text-[#B03A2E]">
          {error}
        </p>
      ) : null}
    </BottomSheet>
  )
}
