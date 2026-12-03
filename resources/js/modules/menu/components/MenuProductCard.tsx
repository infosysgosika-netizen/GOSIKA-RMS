import { Plus, UtensilsCrossed } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import type { MenuProduct } from '@/modules/menu/types'
import { productHasModifiers, productHasVariants, productStartingPrice } from './cart'

interface MenuProductCardProps {
  product: MenuProduct
  currency: string
  onOpen: (product: MenuProduct) => void
  onQuickAdd: (product: MenuProduct) => void
}

export function MenuProductCard({ product, currency, onOpen, onQuickAdd }: MenuProductCardProps) {
  const price = productStartingPrice(product)
  const hasOptions = productHasVariants(product) || productHasModifiers(product)

  return (
    <article
      className={cn(
        'flex gap-3 border-b border-[#EFE8DA] py-4 last:border-b-0',
        !product.is_available && 'opacity-60',
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(product)}
        className="min-w-0 flex-1 text-left"
        aria-label={`View ${product.name}`}
      >
        <div className="flex items-center gap-2">
          <h3 className="text-[14px] font-semibold leading-snug text-[#24352C]">{product.name}</h3>
          {product.is_featured ? (
            <span className="rounded bg-[#F3E3CC] px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.08em] text-[#9A5B16]">
              Popular
            </span>
          ) : null}
        </div>
        {product.description ? (
          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#8A8378]">
            {product.description}
          </p>
        ) : null}
        <div className="mt-1.5 flex items-center gap-2">
          <p className="font-mono text-[13px] font-semibold tabular-nums text-[#24352C]">
            {productHasVariants(product) ? 'From ' : ''}
            {formatCurrency(price, currency)}
          </p>
          {product.preparation_time ? (
            <p className="text-[10px] text-[#A1988B]">· {product.preparation_time} min</p>
          ) : null}
          {!product.is_available ? (
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#B03A2E]">
              · Sold out
            </p>
          ) : null}
        </div>
      </button>

      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => onOpen(product)}
          className="block h-[84px] w-[84px] overflow-hidden rounded-xl bg-[#EDE6D9]"
          aria-label={`View ${product.name}`}
          tabIndex={-1}
        >
          {product.image_url ? (
            <img
              src={product.image_url}
              alt={product.name}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-[#B4A78F]">
              <UtensilsCrossed className="h-6 w-6" />
            </span>
          )}
        </button>
        <button
          type="button"
          disabled={!product.is_available}
          onClick={() => (hasOptions ? onOpen(product) : onQuickAdd(product))}
          aria-label={product.is_available ? `Add ${product.name}` : `${product.name} sold out`}
          className={cn(
            'absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#FFFCF6] shadow-sm transition-colors',
            product.is_available
              ? 'bg-forest text-white hover:bg-forest-800'
              : 'bg-[#C9BFAC] text-white',
          )}
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} />
        </button>
      </div>
    </article>
  )
}
