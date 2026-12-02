import type { CartDraft, CartItem, MenuProduct } from '@/modules/menu/types'

export function cartStorageKey(restaurantSlug: string, branchSlug: string): string {
  return `gosika-cart:${restaurantSlug}:${branchSlug}`
}

function sanitizeItem(value: unknown): CartItem | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const productId = Number(record.productId)
  if (!Number.isFinite(productId) || productId <= 0) return null
  const quantity = Math.max(1, Math.floor(Number(record.quantity) || 1))
  const unitPrice = Number(record.unitPrice) || 0
  const modifiers = Array.isArray(record.modifiers)
    ? record.modifiers
        .filter((modifier): modifier is Record<string, unknown> => Boolean(modifier && typeof modifier === 'object'))
        .map((modifier, index) => ({
          id: Number(modifier.id) || index + 1,
          name: typeof modifier.name === 'string' ? modifier.name : 'Modifier',
          price: Number(modifier.price) || 0,
        }))
    : []

  return {
    key:
      typeof record.key === 'string' && record.key
        ? record.key
        : `${productId}:${record.variantId ?? 0}:${modifiers.map((modifier) => modifier.id).sort((a, b) => a - b).join(',')}`,
    productId,
    productName: typeof record.productName === 'string' ? record.productName : `Item ${productId}`,
    imageUrl: typeof record.imageUrl === 'string' ? record.imageUrl : null,
    variantId: record.variantId == null ? null : Number(record.variantId) || null,
    variantName: typeof record.variantName === 'string' ? record.variantName : null,
    unitPrice,
    quantity,
    notes: typeof record.notes === 'string' ? record.notes : '',
    modifiers,
  }
}

export function loadCart(storageKey: string): CartItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(sanitizeItem).filter((item): item is CartItem => item !== null)
  } catch {
    return []
  }
}

export function saveCart(storageKey: string, items: CartItem[]) {
  if (typeof window === 'undefined') return
  try {
    if (!items.length) {
      window.localStorage.removeItem(storageKey)
      return
    }
    window.localStorage.setItem(storageKey, JSON.stringify(items))
  } catch {
    // Storage can be full or blocked; the in-memory cart still works.
  }
}

export function makeCartKey(draft: CartDraft): string {
  const modifierIds = draft.modifiers
    .map((modifier) => modifier.id)
    .sort((a, b) => a - b)
    .join(',')
  return `${draft.productId}:${draft.variantId ?? 0}:${modifierIds}:${draft.notes.trim().toLowerCase()}`
}

export function addDraftToCart(items: CartItem[], draft: CartDraft): CartItem[] {
  const key = makeCartKey(draft)
  const existing = items.find((item) => item.key === key)
  if (existing) {
    return items.map((item) =>
      item.key === key ? { ...item, quantity: item.quantity + draft.quantity } : item,
    )
  }
  return [...items, { ...draft, key }]
}

export function cartItemCount(items: CartItem[]): number {
  return items.reduce((total, item) => total + item.quantity, 0)
}

export function cartSubtotal(items: CartItem[]): number {
  return items.reduce((total, item) => total + item.unitPrice * item.quantity, 0)
}

export function productStartingPrice(product: MenuProduct): number {
  const availableVariants = product.variants.filter((variant) => variant.is_available)
  if (!availableVariants.length) return product.price
  return Math.min(product.price, ...availableVariants.map((variant) => variant.price))
}

export function productHasVariants(product: MenuProduct): boolean {
  return product.variants.length > 0
}

export function productHasModifiers(product: MenuProduct): boolean {
  return product.modifiers.length > 0
}
