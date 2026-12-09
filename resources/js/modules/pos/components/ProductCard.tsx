import { memo, useState } from 'react'
import { ImageOff, Plus, SlidersHorizontal } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn, formatCurrency } from '@/lib/utils'
import type { Product } from '@/types'

interface ProductCardProps {
  product: Product
  currency: string
  cartQuantity?: number
  density?: 'default' | 'compact' | 'row'
  disabled?: boolean
  onSelect: (product: Product) => void
}

export const ProductCard = memo(function ProductCard({
  product,
  currency,
  cartQuantity = 0,
  density = 'default',
  disabled,
  onSelect,
}: ProductCardProps) {
  const [imageFailed, setImageFailed] = useState(false)

  const availableVariants = (product.variants ?? []).filter(
    (variant) => variant.is_available !== false,
  )
  const available =
    product.is_available !== false &&
    (product.variants?.length ? availableVariants.length > 0 : true)
  const prices = availableVariants.length
    ? availableVariants.map((variant) => Number(variant.price))
    : [Number(product.price)]
  const minPrice = Math.min(...prices)
  const hasRange = prices.length > 1 && Math.max(...prices) !== minPrice

  const hasOptions =
    (product.variants?.length ?? 0) > 0 || (product.modifiers?.length ?? 0) > 0

  if (density === 'row') {
    return (
      <button
        type="button"
        onClick={() => onSelect(product)}
        disabled={disabled || !available}
        aria-label={`${product.name}, ${formatCurrency(minPrice, currency)}${
          available ? '' : ' — unavailable'
        }${cartQuantity > 0 ? `, ${cartQuantity} in cart` : ''}`}
        className={cn(
          'group relative flex min-h-[84px] w-full items-center gap-3 overflow-hidden rounded-xl border bg-surface p-2.5 text-left shadow-card transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/35 disabled:cursor-not-allowed disabled:opacity-55',
          cartQuantity > 0 ? 'border-forest/45 ring-1 ring-forest/15' : 'border-line hover:border-forest/30',
        )}
      >
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-soft">
          {product.image_url && !imageFailed ? (
            <img
              src={product.image_url}
              alt={product.name}
              loading="lazy"
              className="h-full w-full object-cover"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-forest-50 via-surface to-accent-50/60">
              {imageFailed ? (
                <ImageOff className="h-5 w-5 text-muted/50" />
              ) : (
                <span className="text-xl font-semibold text-forest/40">
                  {product.name.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
          )}
          {cartQuantity > 0 ? (
            <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-forest px-1 text-[10px] font-bold text-white shadow-sm">
              {cartQuantity}
            </span>
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-ink">
            {product.name}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="text-[13px] font-semibold text-forest">
              {hasRange ? 'from ' : ''}
              {formatCurrency(minPrice, currency)}
            </span>
            <span
              className={cn(
                'inline-flex items-center gap-1 text-[10px] font-medium',
                available ? 'text-success' : 'text-danger',
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', available ? 'bg-success' : 'bg-danger')} />
              {available ? 'Available' : 'Sold out'}
            </span>
            {hasOptions ? (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-muted">
                · Options
              </span>
            ) : null}
          </div>
        </div>

        <span
          className={cn(
            'inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors',
            available
              ? 'bg-soft text-forest group-hover:bg-forest group-hover:text-white'
              : 'bg-canvas text-muted',
          )}
        >
          {hasOptions ? <SlidersHorizontal className="h-3.5 w-3.5" /> : <Plus className="h-4 w-4" />}
          <span>{hasOptions ? 'Pick' : 'Add'}</span>
        </span>
      </button>
    )
  }

  const isCompact = density === 'compact'

  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      disabled={disabled || !available}
      aria-label={`${product.name}, ${formatCurrency(minPrice, currency)}${
        available ? '' : ' — unavailable'
      }${cartQuantity > 0 ? `, ${cartQuantity} in cart` : ''}`}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-xl border bg-surface text-left shadow-card transition-all active:scale-[0.99] hover:-translate-y-0.5 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/35 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0 disabled:hover:shadow-card',
        cartQuantity > 0
          ? 'border-forest/50 ring-1 ring-forest/20'
          : 'border-line hover:border-forest/25',
      )}
    >
      <div
        className={cn(
          'relative w-full overflow-hidden bg-soft',
          isCompact ? 'aspect-[16/9]' : 'aspect-[4/3]',
        )}
      >
        {product.image_url && !imageFailed ? (
          <img
            src={product.image_url}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-forest-50 via-surface to-accent-50/60">
            {imageFailed ? (
              <ImageOff className={cn('text-muted/50', isCompact ? 'h-5 w-5' : 'h-7 w-7')} />
            ) : (
              <span
                className={cn(
                  'font-semibold tracking-[-0.03em] text-forest/35',
                  isCompact ? 'text-2xl' : 'text-3xl',
                )}
              >
                {product.name.slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>
        )}

        <div className="absolute inset-x-1.5 top-1.5 flex items-start justify-between gap-1">
          {!available ? (
            <Badge variant="danger" className="shadow-sm">
              Unavailable
            </Badge>
          ) : product.is_featured ? (
            <Badge variant="lime" className="shadow-sm">
              Popular
            </Badge>
          ) : (
            <span />
          )}

          {cartQuantity > 0 ? (
            <span
              data-testid={`product-qty-${product.id}`}
              className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-forest px-1.5 text-[11px] font-bold text-white shadow-sm ring-2 ring-surface"
            >
              ×{cartQuantity}
            </span>
          ) : null}
        </div>
      </div>

      <div className={cn('flex flex-1 flex-col', isCompact ? 'p-2' : 'p-2.5 sm:p-3')}>
        <p
          className={cn(
            'line-clamp-2 font-semibold leading-snug text-ink',
            isCompact ? 'text-[12px]' : 'text-[13px]',
          )}
        >
          {product.name}
        </p>

        <div className={cn('mt-1 flex items-center gap-1.5', isCompact ? 'text-[10px]' : 'text-[10px]')}>
          <span
            className={cn(
              'inline-flex items-center gap-1 font-medium',
              available ? 'text-success' : 'text-danger',
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', available ? 'bg-success' : 'bg-danger')} />
            {available ? 'In stock' : 'Sold out'}
          </span>
          {hasOptions ? (
            <span className="truncate font-medium uppercase tracking-[0.04em] text-muted">
              · Options
            </span>
          ) : null}
        </div>

        <div
          className={cn(
            'mt-auto flex items-center justify-between gap-1',
            isCompact ? 'pt-1.5' : 'pt-2.5',
          )}
        >
          <p
            className={cn(
              'min-w-0 truncate font-semibold tabular-nums text-forest',
              isCompact ? 'text-[11px]' : 'text-[12px] sm:text-[13px]',
            )}
          >
            {hasRange ? 'from ' : ''}
            {formatCurrency(minPrice, currency)}
          </p>

          {available ? (
            <span
              className={cn(
                'inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-soft font-semibold text-forest transition-colors group-hover:bg-forest group-hover:text-white',
                isCompact
                  ? 'h-8 w-8 p-0 text-[11px]'
                  : 'min-h-[38px] px-2 text-xs sm:min-h-[40px] sm:px-2.5',
              )}
            >
              {hasOptions ? (
                <SlidersHorizontal className="h-3.5 w-3.5" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {!isCompact ? (
                <span className="hidden min-[400px]:inline">{hasOptions ? 'Select' : 'Add'}</span>
              ) : null}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  )
})
