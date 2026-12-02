import { useState } from 'react'
import { ImageOff, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/lib/utils'
import type { Product } from '@/types'

interface ProductCardProps {
  product: Product
  currency: string
  disabled?: boolean
  onSelect: (product: Product) => void
}

export function ProductCard({ product, currency, disabled, onSelect }: ProductCardProps) {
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

  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      disabled={disabled || !available}
      aria-label={`${product.name}${available ? '' : ' — unavailable'}`}
      className="group relative flex min-h-[190px] flex-col overflow-hidden rounded-xl border border-line bg-surface text-left shadow-card transition-all hover:-translate-y-0.5 hover:border-forest/25 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/35 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0 disabled:hover:shadow-card"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-soft">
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
              <ImageOff className="h-7 w-7 text-muted/50" />
            ) : (
              <span className="text-3xl font-semibold tracking-[-0.03em] text-forest/35">
                {product.name.slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>
        )}
        {!available ? (
          <span className="absolute inset-x-2 top-2">
            <Badge variant="danger" className="shadow-sm">
              Unavailable
            </Badge>
          </span>
        ) : null}
        {available ? (
          <span className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-forest text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
            <Plus className="h-4 w-4" />
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-ink">
          {product.name}
        </p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2.5">
          <div>
            <p className="text-[13px] font-semibold text-forest">
              {hasRange ? 'from ' : ''}
              {formatCurrency(minPrice, currency)}
            </p>
            {hasOptions ? (
              <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-muted">
                Options available
              </p>
            ) : null}
          </div>
          {product.is_featured ? (
            <Badge variant="lime" className="mb-0.5 shrink-0">
              Popular
            </Badge>
          ) : null}
        </div>
      </div>
    </button>
  )
}
