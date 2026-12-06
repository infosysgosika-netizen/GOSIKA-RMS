import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { AlertTriangle, Clock3, MapPin, Phone, Search, ShoppingBag, Sparkles, UtensilsCrossed } from 'lucide-react'
import { Button, ErrorState, Skeleton } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { submitEpayForm } from '@/lib/esewa'
import { cn, formatCurrency } from '@/lib/utils'
import { fetchPublicMenu, publicMenuKeys, submitPublicOrder } from '../api'
import type { CartDraft, CartItem, MenuProduct, PublicOrderResult } from '../types'
import {
  addDraftToCart,
  cartItemCount,
  cartStorageKey,
  cartSubtotal,
  loadCart,
  saveCart,
} from '../components/cart'
import { MenuProductCard } from '../components/MenuProductCard'
import { ProductSheet } from '../components/ProductSheet'
import { CartSheet, type CartCheckoutPayload } from '../components/CartSheet'
import { OrderSuccess } from '../components/OrderSuccess'

export default function PublicMenuPage() {
  const { restaurantSlug = '', branchSlug = '', tableToken } = useParams<{
    restaurantSlug: string
    branchSlug: string
    tableToken?: string
  }>()

  const storageKey = cartStorageKey(restaurantSlug, branchSlug)
  const [cart, setCart] = useState<CartItem[]>(() => loadCart(storageKey))
  const [activeCategory, setActiveCategory] = useState<number | 'all'>('all')
  const [search, setSearch] = useState('')
  const [selectedProduct, setSelectedProduct] = useState<MenuProduct | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [orderResult, setOrderResult] = useState<PublicOrderResult | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    setCart(loadCart(storageKey))
  }, [storageKey])

  useEffect(() => {
    saveCart(storageKey, cart)
  }, [storageKey, cart])

  const menuQuery = useQuery({
    queryKey: publicMenuKeys.menu(restaurantSlug, branchSlug, tableToken),
    queryFn: () => fetchPublicMenu(restaurantSlug, branchSlug, tableToken),
    enabled: Boolean(restaurantSlug && branchSlug),
    staleTime: 60_000,
  })

  const placeOrder = useMutation({
    mutationFn: (payload: CartCheckoutPayload) => {
      const flows = menuQuery.data?.settings.esewaFlows ?? []
      const userAgent = window.navigator.userAgent
      const isFlutterWebView = /wv|Flutter/i.test(userAgent)
      if (payload.paymentMethod === 'esewa' && isFlutterWebView) {
        throw new Error('eSewa checkout is not supported inside this app WebView. Open the menu in your browser.')
      }
      const isMobileBrowser =
        !isFlutterWebView &&
        /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) &&
        window.navigator.maxTouchPoints > 0 &&
        window.innerWidth <= 768
      const paymentFlow =
        isMobileBrowser && flows.includes('intent')
          ? 'intent'
          : flows.includes('epay')
            ? 'epay'
            : flows.includes('intent')
              ? 'intent'
              : undefined

      return submitPublicOrder({
        restaurant: restaurantSlug,
        branch: branchSlug,
        table_token: menuQuery.data?.tableInvalid ? null : tableToken ?? null,
        type: payload.type,
        customer: {
          name: payload.customer.name,
          phone: payload.customer.phone || null,
          email: payload.customer.email || null,
        },
        notes: payload.notes || null,
        payment_method: payload.paymentMethod,
        ...(payload.paymentMethod === 'esewa' && paymentFlow ? { payment_flow: paymentFlow } : {}),
        items: cart.map((item) => ({
          product_id: item.productId,
          variant_id: item.variantId,
          quantity: item.quantity,
          notes: item.notes || null,
          modifiers: item.modifiers.map((m) => m.id),
          modifier_ids: item.modifiers.map((m) => m.id),
        })),
      })
    },
    onSuccess: (result) => {
      setSubmitError(null)
      if (result.payment?.flow === 'intent' && result.payment.deeplink) {
        window.location.assign(result.payment.deeplink)
        return
      }
      if (result.payment?.flow === 'epay' && result.payment.form_url && result.payment.fields) {
        submitEpayForm(result.payment.form_url, result.payment.fields)
        return
      }
      setCart([])
      saveCart(storageKey, [])
      setCartOpen(false)
      setOrderResult(result)
    },
    onError: (error) => {
      setSubmitError(normalizeApiError(error).message)
    },
  })

  const menu = menuQuery.data
  const currency = menu?.settings.currency ?? menu?.restaurant.currency ?? 'NPR'

  const visibleCategories = useMemo(() => {
    if (!menu) return []
    const term = search.trim().toLowerCase()
    return menu.categories
      .filter((category) => activeCategory === 'all' || category.id === activeCategory)
      .map((category) => ({
        ...category,
        products: category.products.filter((product) => {
          if (!term) return true
          return (
            product.name.toLowerCase().includes(term) ||
            (product.description ?? '').toLowerCase().includes(term)
          )
        }),
      }))
      .filter((category) => category.products.length > 0)
  }, [menu, activeCategory, search])

  const featuredProducts = useMemo(() => {
    if (!menu || activeCategory !== 'all' || search.trim()) return []
    return menu.categories
      .flatMap((category) => category.products)
      .filter((product) => product.is_featured && product.is_available)
      .slice(0, 6)
  }, [menu, activeCategory, search])

  const addDraft = (draft: CartDraft) => {
    setCart((prev) => addDraftToCart(prev, draft))
  }

  const quickAdd = (product: MenuProduct) => {
    addDraft({
      productId: product.id,
      productName: product.name,
      imageUrl: product.image_url,
      variantId: null,
      variantName: null,
      unitPrice: product.price,
      quantity: 1,
      notes: '',
      modifiers: [],
    })
  }

  const updateQuantity = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0),
    )
  }

  if (menuQuery.isLoading) {
    return (
      <div className="space-y-4 p-4">
        <Skeleton className="h-44 w-full rounded-2xl" />
        <Skeleton className="h-11 w-full rounded-xl" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-20 rounded-full" />
          <Skeleton className="h-9 w-24 rounded-full" />
          <Skeleton className="h-9 w-24 rounded-full" />
        </div>
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-24 w-full rounded-xl" />
        ))}
      </div>
    )
  }

  if (menuQuery.isError || !menu) {
    return (
      <div className="p-5">
        <ErrorState
          title="Menu could not be loaded"
          description={normalizeApiError(menuQuery.error).message}
          onRetry={() => menuQuery.refetch()}
        />
      </div>
    )
  }

  if (orderResult) {
    return (
      <OrderSuccess
        result={orderResult}
        restaurantName={menu.restaurant.name}
        branchName={menu.branch.name}
        logoUrl={menu.restaurant.logo_url}
        currency={currency}
        tableLabel={menu.table?.label ?? null}
        onOrderAgain={() => setOrderResult(null)}
      />
    )
  }

  const itemCount = cartItemCount(cart)
  const subtotal = cartSubtotal(cart)

  return (
    <div className="pb-28">
      <header className="relative overflow-hidden bg-forest-950 px-4 pb-6 pt-6 text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 10% 10%, #FFD21A 0%, transparent 45%), radial-gradient(circle at 90% 90%, #F97316 0%, transparent 45%)',
          }}
        />
        <div className="relative flex items-start gap-3.5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-white/10">
            {menu.restaurant.logo_url ? (
              <img src={menu.restaurant.logo_url} alt={menu.restaurant.name} className="h-full w-full object-cover" />
            ) : (
              <UtensilsCrossed className="h-6 w-6 text-lime" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate font-serif text-xl font-semibold tracking-[-0.02em] text-white">
                {menu.restaurant.name}
              </h1>
              {menu.table && !menu.tableInvalid ? (
                <span className="rounded-full bg-lime px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-forest-950">
                  Table {menu.table.label}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs font-medium text-white/75">{menu.branch.name}</p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/60">
              {menu.branch.address ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {menu.branch.address}
                </span>
              ) : null}
              {menu.branch.phone ? (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3" /> {menu.branch.phone}
                </span>
              ) : null}
              {menu.settings.estimatedPrepMinutes ? (
                <span className="inline-flex items-center gap-1">
                  <Clock3 className="h-3 w-3" /> ~{menu.settings.estimatedPrepMinutes} min
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      {menu.tableInvalid ? (
        <div className="mx-4 mt-4 flex items-start gap-2.5 rounded-xl border border-[#E6C48D] bg-[#FCF3E3] px-3.5 py-3 text-xs text-[#8A5A10]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            This table QR code could not be verified. You can still browse the menu and place a takeaway or delivery order.
          </p>
        </div>
      ) : null}

      <div className="sticky top-0 z-20 border-b border-[#EDE6D8] bg-[#FFFCF6]/95 px-4 py-3 backdrop-blur">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1988B]" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search dishes, drinks, or ingredients..."
            className="h-10 w-full rounded-xl border border-[#E4DCCD] bg-white pl-9 pr-3 text-sm text-[#24352C] placeholder:text-[#A1988B] focus:border-forest/50 focus:outline-none focus:ring-2 focus:ring-forest/15"
          />
        </div>

        <div className="mt-2.5 flex gap-2 overflow-x-auto pb-0.5 scrollbar-thin">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={cn(
              'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
              activeCategory === 'all'
                ? 'bg-forest text-white'
                : 'border border-[#E4DCCD] bg-white text-[#5D6861] hover:border-forest/30',
            )}
          >
            All items
          </button>
          {menu.categories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setActiveCategory(category.id)}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                activeCategory === category.id
                  ? 'bg-forest text-white'
                  : 'border border-[#E4DCCD] bg-white text-[#5D6861] hover:border-forest/30',
              )}
            >
              {category.name}
            </button>
          ))}
        </div>
      </div>

      <main className="px-4 pt-4">
        {featuredProducts.length > 0 ? (
          <section className="mb-6">
            <div className="mb-2 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A8378]">
                Chef’s picks
              </h2>
            </div>
            <div className="rounded-2xl border border-[#EDE6D8] bg-white px-3.5">
              {featuredProducts.map((product) => (
                <MenuProductCard
                  key={`featured-${product.id}`}
                  product={product}
                  currency={currency}
                  onOpen={setSelectedProduct}
                  onQuickAdd={quickAdd}
                />
              ))}
            </div>
          </section>
        ) : null}

        {visibleCategories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DFD6C5] bg-white px-4 py-12 text-center">
            <p className="text-sm font-semibold text-[#24352C]">No matching dishes found</p>
            <p className="mt-1 text-xs text-[#8A8378]">
              Try clearing your search or choosing another category.
            </p>
            {search || activeCategory !== 'all' ? (
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setSearch('')
                  setActiveCategory('all')
                }}
              >
                Reset filters
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-6">
            {visibleCategories.map((category) => (
              <section key={category.id}>
                <div className="mb-2">
                  <h2 className="text-base font-bold tracking-[-0.01em] text-[#24352C]">
                    {category.name}
                  </h2>
                  {category.description ? (
                    <p className="text-xs text-[#8A8378]">{category.description}</p>
                  ) : null}
                </div>
                <div className="rounded-2xl border border-[#EDE6D8] bg-white px-3.5">
                  {category.products.map((product) => (
                    <MenuProductCard
                      key={product.id}
                      product={product}
                      currency={currency}
                      onOpen={setSelectedProduct}
                      onQuickAdd={quickAdd}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {itemCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg px-4 pb-4 pt-2">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex h-13 w-full items-center justify-between rounded-2xl bg-forest px-4 py-3 text-white shadow-lg transition-colors hover:bg-forest-800"
          >
            <span className="flex items-center gap-2.5">
              <span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-lime px-1.5 font-mono text-xs font-bold text-forest-950">
                {itemCount}
              </span>
              <span className="text-sm font-semibold">View order</span>
            </span>
            <span className="flex items-center gap-2 font-mono text-sm font-semibold tabular-nums">
              {formatCurrency(subtotal, currency)}
              <ShoppingBag className="h-4 w-4 text-lime" />
            </span>
          </button>
        </div>
      ) : null}

      <ProductSheet
        open={Boolean(selectedProduct)}
        product={selectedProduct}
        currency={currency}
        onClose={() => setSelectedProduct(null)}
        onAdd={addDraft}
      />

      <CartSheet
        open={cartOpen}
        items={cart}
        currency={currency}
        settings={menu.settings}
        hasTable={Boolean(menu.table)}
        tableLabel={menu.table?.label ?? null}
        tableInvalid={menu.tableInvalid}
        submitting={placeOrder.isPending}
        submitError={submitError}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={updateQuantity}
        onRemove={(key) => setCart((prev) => prev.filter((item) => item.key !== key))}
        onClear={() => setCart([])}
        onSubmit={(payload) => placeOrder.mutate(payload)}
      />
    </div>
  )
}
