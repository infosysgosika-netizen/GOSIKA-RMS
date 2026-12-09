import { useEffect, useMemo, useState } from 'react'
import { Check, Minus, Plus } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input, Label, Textarea } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { cn, formatCurrency } from '@/lib/utils'
import type { Product } from '@/types'
import type { CartItemInput, CartModifier } from '@/modules/pos/types'

interface ModifierDialogProps {
  product: Product | null
  open: boolean
  currency: string
  onOpenChange: (open: boolean) => void
  onAdd: (item: CartItemInput) => void
}

export function ModifierDialog({
  product,
  open,
  currency,
  onOpenChange,
  onAdd,
}: ModifierDialogProps) {
  const [variantId, setVariantId] = useState<number | undefined>()
  const [selections, setSelections] = useState<Record<number, number[]>>({})
  const [quantity, setQuantity] = useState(1)
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<number, string>>({})

  useEffect(() => {
    if (!open || !product) return
    const defaultVariant =
      product.variants?.find((variant) => variant.is_default) ??
      product.variants?.find((variant) => variant.is_available !== false) ??
      product.variants?.[0]
    setVariantId(defaultVariant?.id)
    const defaults: Record<number, number[]> = {}
    product.modifiers?.forEach((group) => {
      const preselected = group.options
        .filter((option) => option.is_default && option.is_available !== false)
        .map((option) => option.id)
      if (preselected.length) defaults[group.id] = preselected
    })
    setSelections(defaults)
    setQuantity(1)
    setNotes('')
    setErrors({})
  }, [open, product])

  const selectedOptions = useMemo(() => {
    if (!product) return []
    return (product.modifiers ?? []).flatMap((group) =>
      group.options.filter((option) => (selections[group.id] ?? []).includes(option.id)),
    )
  }, [product, selections])

  const selectedVariant = product?.variants?.find((variant) => variant.id === variantId)
  const basePrice = Number(selectedVariant?.price ?? product?.price ?? 0)
  const unitPrice =
    basePrice + selectedOptions.reduce((sum, option) => sum + Number(option.price ?? 0), 0)

  if (!product) return null

  const toggleOption = (
    groupId: number,
    optionId: number,
    type: 'single' | 'multiple',
    maxSelect?: number,
  ) => {
    setErrors((current) => {
      const next = { ...current }
      delete next[groupId]
      return next
    })
    if (type === 'single') {
      setSelections((current) => ({ ...current, [groupId]: [optionId] }))
      return
    }
    const existing = selections[groupId] ?? []
    if (existing.includes(optionId)) {
      setSelections((current) => ({
        ...current,
        [groupId]: existing.filter((id) => id !== optionId),
      }))
      return
    }
    if (maxSelect && existing.length >= maxSelect) {
      setErrors((currentErrors) => ({
        ...currentErrors,
        [groupId]: `Choose up to ${maxSelect} option${maxSelect > 1 ? 's' : ''}.`,
      }))
      return
    }
    setSelections((current) => ({ ...current, [groupId]: [...existing, optionId] }))
  }

  const handleAdd = () => {
    const nextErrors: Record<number, string> = {}
    const modifiers: CartModifier[] = []

    ;(product.modifiers ?? []).forEach((group) => {
      const selected = selections[group.id] ?? []
      const minimum = group.is_required ? Math.max(group.min_select ?? 1, 1) : (group.min_select ?? 0)
      if (selected.length < minimum) {
        nextErrors[group.id] = group.is_required
          ? `Choose at least ${minimum} option${minimum > 1 ? 's' : ''}.`
          : `Choose ${minimum} options.`
      }
      if (group.max_select && selected.length > group.max_select) {
        nextErrors[group.id] = `Choose up to ${group.max_select} options.`
      }
      group.options.forEach((option) => {
        if (selected.includes(option.id)) {
          modifiers.push({
            optionId: option.id,
            groupId: group.id,
            groupName: group.name,
            name: option.name,
            price: Number(option.price ?? 0),
            quantity: 1,
          })
        }
      })
    })

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    onAdd({
      productId: product.id,
      productName: product.name,
      imageUrl: product.image_url,
      variantId: selectedVariant?.id,
      variantName: selectedVariant?.name ?? null,
      basePrice,
      unitPrice,
      quantity,
      taxRate: Number(product.tax_rate ?? 0),
      modifiers,
      notes: notes.trim(),
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="flex max-h-[92dvh] flex-col overflow-hidden p-0">
        <div className="flex shrink-0 items-start gap-3 border-b border-line p-4 pr-12 sm:gap-4 sm:p-5 sm:pr-14">
          {product.image_url ? (
            <img
              src={product.image_url}
              alt=""
              className="h-14 w-14 shrink-0 rounded-xl border border-line object-cover sm:h-16 sm:w-16"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-soft text-xl font-semibold text-forest/50 sm:h-16 sm:w-16">
              {product.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <DialogHeader className="mb-0">
              <DialogTitle className="text-base sm:text-lg">{product.name}</DialogTitle>
              <DialogDescription className="text-xs sm:text-sm">
                Choose options and quantity. Required choices are marked.
              </DialogDescription>
            </DialogHeader>
            <p className="mt-1 text-sm font-semibold text-forest">
              {formatCurrency(unitPrice, currency)}
              <span className="ml-1 text-[11px] font-normal text-muted">per item</span>
            </p>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 scrollbar-thin sm:px-6 sm:py-5">
          {product.variants?.length ? (
            <section>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <Label required>Size / variant</Label>
                {selectedVariant?.is_available === false ? (
                  <Badge variant="danger">Unavailable</Badge>
                ) : null}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {product.variants.map((variant) => {
                  const unavailable = variant.is_available === false
                  const active = variant.id === variantId
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      disabled={unavailable}
                      onClick={() => setVariantId(variant.id)}
                      aria-pressed={active}
                      className={cn(
                        'flex min-h-[52px] items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45',
                        active
                          ? 'border-forest bg-soft/70 ring-1 ring-forest/20'
                          : 'border-line bg-surface hover:border-forest/30 hover:bg-canvas',
                      )}
                    >
                      <span className="text-[13px] font-medium text-ink">
                        {variant.name}
                        {unavailable ? ' (sold out)' : ''}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold text-forest">
                          {formatCurrency(variant.price, currency)}
                        </span>
                        {active ? <Check className="h-4 w-4 text-forest" /> : null}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          ) : null}

          {(product.modifiers ?? []).map((group) => {
            const selected = selections[group.id] ?? []
            const isSingle = group.type === 'single'
            return (
              <section key={group.id}>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Label required={group.is_required}>{group.name}</Label>
                    {group.is_required ? (
                      <Badge variant="accent">Required</Badge>
                    ) : group.min_select ? (
                      <Badge variant="neutral">Min {group.min_select}</Badge>
                    ) : null}
                  </div>
                  <span className="text-[11px] text-muted">
                    {isSingle ? 'Choose one' : group.max_select ? `Choose up to ${group.max_select}` : 'Choose any'}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {group.options.map((option) => {
                    const unavailable = option.is_available === false
                    const active = selected.includes(option.id)
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={unavailable}
                        aria-pressed={active}
                        onClick={() =>
                          toggleOption(group.id, option.id, group.type, group.max_select)
                        }
                        className={cn(
                          'flex min-h-[48px] items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45',
                          active
                            ? 'border-forest bg-soft/70 ring-1 ring-forest/20'
                            : 'border-line bg-surface hover:border-forest/30 hover:bg-canvas',
                        )}
                      >
                        <span className="flex items-center gap-2 text-[13px] font-medium text-ink">
                          <span
                            className={cn(
                              'flex h-4 w-4 shrink-0 items-center justify-center border',
                              isSingle ? 'rounded-full' : 'rounded',
                              active ? 'border-forest bg-forest text-white' : 'border-line bg-surface',
                            )}
                          >
                            {active ? <Check className="h-3 w-3" /> : null}
                          </span>
                          {option.name}
                        </span>
                        {Number(option.price) > 0 ? (
                          <span className="text-xs font-semibold text-muted">
                            +{formatCurrency(option.price, currency)}
                          </span>
                        ) : null}
                      </button>
                    )
                  })}
                </div>
                {errors[group.id] ? (
                  <p className="mt-1.5 text-xs font-medium text-danger">{errors[group.id]}</p>
                ) : null}
              </section>
            )
          })}

          <section className="space-y-2">
            <Label htmlFor="modifier-notes">Item note (optional)</Label>
            <Textarea
              id="modifier-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="e.g. no onions, extra spicy, allergy note…"
              className="min-h-[72px]"
            />
          </section>
        </div>

        <div className="shrink-0 border-t border-line bg-[#FAFBF8] p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="text-[13px] font-medium text-muted">Quantity</span>
              <div className="flex items-center rounded-lg border border-line bg-surface">
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                  className="flex h-11 w-11 items-center justify-center text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center text-sm font-semibold text-ink">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.min(99, value + 1))}
                  aria-label="Increase quantity"
                  className="flex h-11 w-11 items-center justify-center text-muted transition-colors hover:bg-canvas hover:text-ink"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <div className="text-right sm:mr-2">
                <p className="text-[11px] text-muted">Line total</p>
                <p className="text-lg font-semibold text-ink">
                  {formatCurrency(unitPrice * quantity, currency)}
                </p>
              </div>
              <Button variant="accent" size="lg" onClick={handleAdd} className="min-w-[140px]">
                <Plus className="h-4 w-4" /> Add to order
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
