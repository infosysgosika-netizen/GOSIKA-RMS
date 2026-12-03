import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChefHat,
  CircleAlert,
  Pause,
  ReceiptText,
  SearchX,
  ShoppingCart,
  UtensilsCrossed,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { SearchInput } from '@/components/ui/search-input'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState, ErrorState, Spinner } from '@/components/ui/states'
import { Skeleton } from '@/components/ui/skeleton'
import { cn, formatCurrency } from '@/lib/utils'
import { normalizeApiError } from '@/lib/api/client'
import { useAuthStore } from '@/stores/auth-store'
import type { Order, Product, RestaurantTable } from '@/types'
import { posApi } from '@/modules/pos/api'
import { calculateTotals, usePosCart } from '@/modules/pos/store'
import type {
  CheckoutResponse,
  CreateOrderPayload,
  StoredReceipt,
} from '@/modules/pos/types'
import { ProductCard } from '@/modules/pos/components/ProductCard'
import { CartPanel } from '@/modules/pos/components/CartPanel'
import { ModifierDialog } from '@/modules/pos/components/ModifierDialog'
import { TablePicker } from '@/modules/pos/components/TablePicker'
import { CheckoutDialog } from '@/modules/pos/components/CheckoutDialog'
import { ReceiptDialog } from '@/modules/pos/components/ReceiptDialog'
import { HeldOrdersSheet } from '@/modules/pos/components/HeldOrdersSheet'
import { OpenBillsSheet } from '@/modules/pos/components/OpenBillsSheet'

const SHORTCUT_KEYS: Array<{ key: string; label: string }> = [
  { key: 'F2', label: 'Search menu' },
  { key: 'F4', label: 'Hold order' },
  { key: 'F9', label: 'Take payment' },
  { key: 'Esc', label: 'Close' },
]

export default function PosPage() {
  const queryClient = useQueryClient()

  const user = useAuthStore((state) => state.user)
  const canCreate = useAuthStore((state) => state.hasPermission('orders.create'))
  const canDiscount = useAuthStore((state) => state.hasPermission('orders.discount'))
  const currency = user?.tenant?.currency ?? 'NPR'

  const orderType = usePosCart((state) => state.orderType)
  const tableId = usePosCart((state) => state.tableId)
  const tableLabel = usePosCart((state) => state.tableLabel)
  const customerName = usePosCart((state) => state.customerName)
  const customerPhone = usePosCart((state) => state.customerPhone)
  const items = usePosCart((state) => state.items)
  const notes = usePosCart((state) => state.notes)
  const discount = usePosCart((state) => state.discount)
  const currentOrderId = usePosCart((state) => state.currentOrderId)
  const lastReceipt = usePosCart((state) => state.lastReceipt)

  const addItem = usePosCart((state) => state.addItem)
  const setTable = usePosCart((state) => state.setTable)
  const setCurrentOrder = usePosCart((state) => state.setCurrentOrder)
  const loadOrder = usePosCart((state) => state.loadOrder)
  const clearCart = usePosCart((state) => state.clearCart)
  const setLastReceipt = usePosCart((state) => state.setLastReceipt)

  const [activeCategory, setActiveCategory] = useState<number | 'all'>('all')
  const [search, setSearch] = useState('')
  const [modifierProduct, setModifierProduct] = useState<Product | null>(null)
  const [tablePickerOpen, setTablePickerOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [checkoutOrder, setCheckoutOrder] = useState<Order | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [receiptData, setReceiptData] = useState<CheckoutResponse | null>(null)
  const [heldOpen, setHeldOpen] = useState(false)
  const [openBillsOpen, setOpenBillsOpen] = useState(false)
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)
  const [mobileCartOpen, setMobileCartOpen] = useState(false)
  const [creatingDraft, setCreatingDraft] = useState(false)

  const searchContainerRef = useRef<HTMLDivElement>(null)

  const menuQuery = useQuery({
    queryKey: ['pos', 'menu'],
    queryFn: posApi.menu,
    staleTime: 60_000,
  })
  const tablesQuery = useQuery({
    queryKey: ['pos', 'tables'],
    queryFn: posApi.tables,
    staleTime: 20_000,
  })
  const heldQuery = useQuery({
    queryKey: ['pos', 'held-orders'],
    queryFn: posApi.heldOrders,
    staleTime: 15_000,
  })
  const openBillsQuery = useQuery({
    queryKey: ['pos', 'open-orders'],
    queryFn: posApi.openOrders,
    staleTime: 15_000,
  })

  const categories = menuQuery.data?.categories ?? []
  const serviceChargeRate = menuQuery.data?.service_charge_rate ?? 0
  const taxInclusive = menuQuery.data?.tax_inclusive ?? false
  const totals = calculateTotals(items, discount, serviceChargeRate, taxInclusive)

  const allProducts = useMemo(
    () => categories.flatMap((category) => category.products),
    [categories],
  )

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase()
    const base =
      activeCategory === 'all'
        ? allProducts
        : (categories.find((category) => category.id === activeCategory)?.products ?? [])
    if (!term) return base
    return base.filter((product) => {
      const haystack = [
        product.name,
        product.sku,
        product.barcode,
        product.category?.name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(term)
    })
  }, [activeCategory, allProducts, categories, search])

  const invalidateRegister = () => {
    queryClient.invalidateQueries({ queryKey: ['pos', 'tables'] })
    queryClient.invalidateQueries({ queryKey: ['pos', 'held-orders'] })
    queryClient.invalidateQueries({ queryKey: ['pos', 'open-orders'] })
    queryClient.invalidateQueries({ queryKey: ['orders'] })
    queryClient.invalidateQueries({ queryKey: ['payments'] })
    queryClient.invalidateQueries({ queryKey: ['shifts'] })
  }

  const buildPayload = (): CreateOrderPayload => ({
    type: orderType,
    ...(orderType === 'dine_in' && tableId ? { table_id: tableId } : {}),
    ...(orderType !== 'dine_in' && customerName.trim()
      ? { customer_name: customerName.trim() }
      : {}),
    ...(orderType !== 'dine_in' && customerPhone.trim()
      ? { customer_phone: customerPhone.trim() }
      : {}),
    ...(notes.trim() ? { notes: notes.trim() } : {}),
    items: items.map((item) => ({
      product_id: item.productId,
      ...(item.variantId ? { variant_id: item.variantId } : {}),
      quantity: item.quantity,
      ...(item.modifiers.length
        ? { modifier_option_ids: item.modifiers.map((modifier) => modifier.optionId) }
        : {}),
      ...(item.notes?.trim() ? { notes: item.notes.trim() } : {}),
    })),
  })

  const validateOrder = (): boolean => {
    if (!canCreate) {
      toast.error('You do not have permission to create orders.')
      return false
    }
    if (items.length === 0) {
      toast.error('Add at least one item to the order.')
      return false
    }
    if (orderType === 'dine_in' && !tableId) {
      setTablePickerOpen(true)
      toast.error('Select a dine-in table first.')
      return false
    }
    return true
  }

  const handleProductSelect = (product: Product) => {
    if (!canCreate) {
      toast.error('You need the orders.create permission to add items.')
      return
    }
    if (product.variants?.length || product.modifiers?.length) {
      setModifierProduct(product)
      return
    }
    addItem({
      productId: product.id,
      productName: product.name,
      imageUrl: product.image_url,
      variantId: undefined,
      variantName: null,
      basePrice: Number(product.price),
      unitPrice: Number(product.price),
      quantity: 1,
      taxRate: Number(product.tax_rate ?? 0),
      modifiers: [],
      notes: '',
    })
    toast.success(`${product.name} added`, { duration: 1200 })
  }

  const handleTableSelect = (table: RestaurantTable) => {
    setTable(table.id, table.name || `Table ${table.number}`)
    toast.success(`Table ${table.number} selected`, { duration: 1200 })
  }

  const handlePayNow = async () => {
    if (!validateOrder()) return
    setCreatingDraft(true)
    try {
      const order = currentOrderId
        ? await posApi.getOrder(currentOrderId)
        : await posApi.createOrder(buildPayload())
      if (!currentOrderId) {
        setCurrentOrder(order.id, order.order_number)
      }
      setCheckoutOrder(order)
      setCheckoutOpen(true)
      setMobileCartOpen(false)
    } catch (error) {
      toast.error(normalizeApiError(error).message)
    } finally {
      setCreatingDraft(false)
    }
  }

  const holdMutation = useMutation({
    mutationFn: async () => {
      let orderId = currentOrderId
      if (!orderId) {
        const created = await posApi.createOrder(buildPayload())
        orderId = created.id
      }
      await posApi.holdOrder(orderId)
      return orderId
    },
    onSuccess: (orderId) => {
      toast.success(`Order held (#${orderId}). Resume it from Held orders.`)
      clearCart()
      setMobileCartOpen(false)
      invalidateRegister()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const discardMutation = useMutation({
    mutationFn: (id: number) => posApi.discardHeld(id),
    onSuccess: () => {
      toast.success('Held order discarded')
      invalidateRegister()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const resumeHeldMutation = useMutation({
    mutationFn: async (id: number) => {
      const resumed = await posApi.resumeOrder(id)
      if (resumed.items?.length) return resumed
      return posApi.getOrder(resumed.id)
    },
    onSuccess: (order) => {
      loadOrder(order)
      setHeldOpen(false)
      toast.success(`${order.order_number} resumed`)
      invalidateRegister()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const resumeBillMutation = useMutation({
    mutationFn: (id: number) => posApi.getOrder(id),
    onSuccess: (order) => {
      loadOrder(order)
      setOpenBillsOpen(false)
      toast.success(`${order.order_number} resumed`)
      invalidateRegister()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const cartEmptyForResume = () => {
    if (items.length > 0) {
      toast.error('Clear or hold the current cart before resuming another bill.')
      return false
    }
    return true
  }

  const handleHold = () => {
    if (!validateOrder()) return
    holdMutation.mutate()
  }

  const handleResumeHeld = (id: number) => {
    if (!cartEmptyForResume()) return
    resumeHeldMutation.mutate(id)
  }

  const handleResumeBill = (id: number) => {
    if (!cartEmptyForResume()) return
    resumeBillMutation.mutate(id)
  }

  const handleCheckoutSuccess = (response: CheckoutResponse) => {
    const stored: StoredReceipt = {
      order: response.order,
      receipt: response.receipt,
      payments: response.payments ?? (response.payment ? [response.payment] : []),
      savedAt: new Date().toISOString(),
    }
    setLastReceipt(stored)
    setReceiptData(response)
    setReceiptOpen(true)
    setCheckoutOpen(false)
    setCheckoutOrder(null)
    setMobileCartOpen(false)
    clearCart()
    invalidateRegister()
  }

  const handleNewOrder = () => {
    setReceiptOpen(false)
    setReceiptData(null)
    clearCart()
    setMobileCartOpen(false)
    window.setTimeout(() => {
      searchContainerRef.current?.querySelector('input')?.focus()
    }, 50)
  }

  const handlePrintLast = () => {
    if (!lastReceipt) {
      toast.error('No receipt has been printed in this session yet.')
      return
    }
    setReceiptData({
      order: lastReceipt.order,
      receipt: lastReceipt.receipt,
      payments: lastReceipt.payments,
    })
    setReceiptOpen(true)
  }

  const handleClear = () => {
    if (items.length === 0) return
    setClearConfirmOpen(true)
  }

  const anyModalOpen =
    Boolean(modifierProduct) ||
    tablePickerOpen ||
    checkoutOpen ||
    receiptOpen ||
    heldOpen ||
    openBillsOpen ||
    clearConfirmOpen

  const shortcutRef = useRef<{ hold: () => void; pay: () => void; locked: boolean }>({
    hold: () => undefined,
    pay: () => undefined,
    locked: false,
  })
  shortcutRef.current = { hold: handleHold, pay: handlePayNow, locked: anyModalOpen }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'F2') {
        if (shortcutRef.current.locked) return
        event.preventDefault()
        const input = searchContainerRef.current?.querySelector('input')
        input?.focus()
        input?.select()
        return
      }
      if (event.key === 'F4') {
        if (shortcutRef.current.locked) return
        event.preventDefault()
        shortcutRef.current.hold()
        return
      }
      if (event.key === 'F9') {
        if (shortcutRef.current.locked) return
        event.preventDefault()
        shortcutRef.current.pay()
        return
      }
      if (event.key === 'Escape') {
        setMobileCartOpen(false)
        setHeldOpen(false)
        setOpenBillsOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const tablePickerTables = tablesQuery.data ?? []
  const heldOrders = heldQuery.data ?? []
  const openBills = openBillsQuery.data ?? []

  return (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      <div className="flex min-h-0 flex-1">
        {/* Catalog */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="shrink-0 border-b border-line bg-surface/95 px-3 py-2.5 backdrop-blur sm:px-4">
            <div className="flex items-center gap-2">
              <div ref={searchContainerRef} className="min-w-0 flex-1">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Search products, SKU or barcode…"
                  aria-label="Search menu"
                />
              </div>
              <div className="hidden items-center gap-1.5 sm:flex">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setHeldOpen(true)}
                  className="h-10"
                >
                  <Pause className="h-3.5 w-3.5" />
                  Held
                  <Badge variant={heldOrders.length ? 'warning' : 'neutral'}>
                    {heldOrders.length}
                  </Badge>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setOpenBillsOpen(true)}
                  className="h-10"
                >
                  <ReceiptText className="h-3.5 w-3.5" />
                  Open bills
                  <Badge variant={openBills.length ? 'accent' : 'neutral'}>
                    {openBills.length}
                  </Badge>
                </Button>
              </div>
            </div>

            <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                aria-pressed={activeCategory === 'all'}
                className={cn(
                  'inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition-colors',
                  activeCategory === 'all'
                    ? 'border-forest bg-forest text-white'
                    : 'border-line bg-surface text-muted hover:border-forest/30 hover:text-forest',
                )}
              >
                <UtensilsCrossed className="h-3.5 w-3.5" />
                All items
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px]',
                    activeCategory === 'all' ? 'bg-white/15 text-white' : 'bg-canvas text-muted',
                  )}
                >
                  {allProducts.length}
                </span>
              </button>
              {categories.map((category) => {
                const active = activeCategory === category.id
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setActiveCategory(category.id)}
                    aria-pressed={active}
                    className={cn(
                      'inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition-colors',
                      active
                        ? 'border-forest bg-forest text-white'
                        : 'border-line bg-surface text-muted hover:border-forest/30 hover:text-forest',
                    )}
                  >
                    {category.name}
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px]',
                        active ? 'bg-white/15 text-white' : 'bg-canvas text-muted',
                      )}
                    >
                      {category.products.length}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 scrollbar-thin sm:px-4">
            {!canCreate ? (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-accent/30 bg-accent-50 px-3.5 py-3 text-[12px] leading-relaxed text-accent-700">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                Your role can browse the menu but cannot create orders. Ask a manager for the
                <span className="mx-1 font-semibold">orders.create</span> permission.
              </div>
            ) : null}

            {menuQuery.isLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div key={index} className="overflow-hidden rounded-xl border border-line bg-surface">
                    <Skeleton className="aspect-[4/3] w-full rounded-none" />
                    <div className="space-y-2 p-3">
                      <Skeleton className="h-3 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : menuQuery.isError ? (
              <ErrorState
                title="Could not load the menu"
                description="The POS catalog is unavailable right now. Check the connection and retry."
                onRetry={() => menuQuery.refetch()}
              />
            ) : filteredProducts.length === 0 ? (
              <EmptyState
                icon={search ? <SearchX /> : <ChefHat />}
                title={search ? 'No products match your search' : 'No products on this menu'}
                description={
                  search
                    ? 'Try a shorter search term or switch category.'
                    : 'Add products and categories in the catalog before opening the register.'
                }
                action={
                  search ? (
                    <Button variant="secondary" onClick={() => setSearch('')}>
                      Clear search
                    </Button>
                  ) : null
                }
              />
            ) : (
              <>
                <div className="mb-2.5 flex items-center justify-between gap-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                    {activeCategory === 'all'
                      ? 'All products'
                      : categories.find((category) => category.id === activeCategory)?.name}
                  </p>
                  <p className="text-[11px] text-muted">
                    {filteredProducts.length} item{filteredProducts.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      currency={currency}
                      disabled={!canCreate}
                      onSelect={handleProductSelect}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="hidden shrink-0 items-center gap-4 border-t border-line bg-surface px-4 py-1.5 lg:flex">
            {SHORTCUT_KEYS.map((shortcut) => (
              <span key={shortcut.key} className="inline-flex items-center gap-1 text-[10px] text-muted">
                <kbd className="rounded border border-line bg-[#FAFBF8] px-1 py-0.5 font-mono text-[9px] font-semibold text-ink">
                  {shortcut.key}
                </kbd>
                {shortcut.label}
              </span>
            ))}
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted">
              <CircleAlert className="h-3 w-3" /> Totals shown in the cart are estimates
            </span>
          </div>
        </section>

        {/* Desktop cart */}
        <aside className="hidden w-[390px] shrink-0 border-l border-line bg-surface lg:block xl:w-[430px]">
          <CartPanel
            currency={currency}
            serviceChargeRate={serviceChargeRate}
            taxInclusive={taxInclusive}
            canCreate={canCreate}
            canDiscount={canDiscount}
            onCheckout={handlePayNow}
            onHold={handleHold}
            onClear={handleClear}
            onPrintLast={handlePrintLast}
            onOpenHeld={() => setHeldOpen(true)}
            onOpenBills={() => setOpenBillsOpen(true)}
            onOpenTablePicker={() => setTablePickerOpen(true)}
            heldCount={heldOrders.length}
            openBillsCount={openBills.length}
            holding={holdMutation.isPending || creatingDraft}
          />
        </aside>
      </div>

      {/* Mobile cart bar */}
      <div className="flex shrink-0 items-center gap-2 border-t border-line bg-surface px-3 py-2.5 lg:hidden">
        <Button
          variant="secondary"
          onClick={() => setHeldOpen(true)}
          className="h-11 px-3"
          aria-label="Held orders"
        >
          <Pause className="h-4 w-4" />
          <span className="hidden sm:inline">Held</span>
          <Badge variant={heldOrders.length ? 'warning' : 'neutral'}>{heldOrders.length}</Badge>
        </Button>
        <Button
          variant="secondary"
          onClick={() => setOpenBillsOpen(true)}
          className="h-11 px-3"
          aria-label="Open bills"
        >
          <ReceiptText className="h-4 w-4" />
          <span className="hidden sm:inline">Bills</span>
          <Badge variant={openBills.length ? 'accent' : 'neutral'}>{openBills.length}</Badge>
        </Button>
        <Button
          variant="accent"
          onClick={() => setMobileCartOpen(true)}
          className="h-11 min-w-0 flex-1 justify-between"
        >
          <span className="inline-flex items-center gap-2">
            <ShoppingCart className="h-4 w-4" />
            <span className="truncate">{totals.itemCount} items</span>
          </span>
          <span className="shrink-0 font-semibold">{formatCurrency(totals.total, currency)}</span>
        </Button>
      </div>

      {/* Mobile cart sheet */}
      {mobileCartOpen ? (
        <div className="fixed inset-0 z-[60] flex justify-end lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="Close cart"
            className="absolute inset-0 bg-forest-950/45 backdrop-blur-[2px]"
            onClick={() => setMobileCartOpen(false)}
          />
          <div className="relative h-full w-full max-w-md animate-slide-in-right bg-surface shadow-pop">
            <CartPanel
              currency={currency}
              serviceChargeRate={serviceChargeRate}
              taxInclusive={taxInclusive}
              canCreate={canCreate}
              canDiscount={canDiscount}
              onCheckout={handlePayNow}
              onHold={handleHold}
              onClear={handleClear}
              onPrintLast={handlePrintLast}
              onOpenHeld={() => {
                setMobileCartOpen(false)
                setHeldOpen(true)
              }}
              onOpenBills={() => {
                setMobileCartOpen(false)
                setOpenBillsOpen(true)
              }}
              onOpenTablePicker={() => setTablePickerOpen(true)}
              heldCount={heldOrders.length}
              openBillsCount={openBills.length}
              holding={holdMutation.isPending || creatingDraft}
              onClose={() => setMobileCartOpen(false)}
            />
          </div>
        </div>
      ) : null}

      <ModifierDialog
        product={modifierProduct}
        open={Boolean(modifierProduct)}
        currency={currency}
        onOpenChange={(open) => {
          if (!open) setModifierProduct(null)
        }}
        onAdd={(item) => {
          addItem(item)
          toast.success(`${item.productName} added`, { duration: 1200 })
        }}
      />

      <TablePicker
        open={tablePickerOpen}
        onOpenChange={setTablePickerOpen}
        tables={tablePickerTables}
        loading={tablesQuery.isLoading}
        error={tablesQuery.isError}
        onRetry={() => tablesQuery.refetch()}
        selectedTableId={tableId}
        onSelect={handleTableSelect}
      />

      <CheckoutDialog
        open={checkoutOpen}
        onOpenChange={(open) => {
          setCheckoutOpen(open)
          if (!open) setCheckoutOrder(null)
        }}
        order={checkoutOrder}
        currency={currency}
        canDiscount={canDiscount}
        initialDiscount={totals.discount}
        onSuccess={handleCheckoutSuccess}
      />

      <ReceiptDialog
        open={receiptOpen}
        onOpenChange={(open) => {
          setReceiptOpen(open)
          if (!open) setReceiptData(null)
        }}
        data={receiptData}
        currency={currency}
        canCreate={canCreate}
        onNewOrder={handleNewOrder}
      />

      <HeldOrdersSheet
        open={heldOpen}
        onClose={() => setHeldOpen(false)}
        orders={heldOrders}
        currency={currency}
        loading={heldQuery.isLoading}
        error={heldQuery.isError}
        onRetry={() => heldQuery.refetch()}
        onResume={handleResumeHeld}
        resumingId={resumeHeldMutation.isPending ? (resumeHeldMutation.variables ?? null) : null}
        onDiscard={(id) => discardMutation.mutate(id)}
        discardingId={discardMutation.isPending ? (discardMutation.variables ?? null) : null}
      />

      <OpenBillsSheet
        open={openBillsOpen}
        onClose={() => setOpenBillsOpen(false)}
        orders={openBills}
        currency={currency}
        loading={openBillsQuery.isLoading}
        error={openBillsQuery.isError}
        onRetry={() => openBillsQuery.refetch()}
        onResume={handleResumeBill}
        resumingId={resumeBillMutation.isPending ? (resumeBillMutation.variables ?? null) : null}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        onOpenChange={setClearConfirmOpen}
        title="Clear this cart?"
        description="All items, notes, customer details and the selected table will be removed. This cannot be undone."
        confirmLabel="Clear cart"
        onConfirm={() => {
          clearCart()
          setClearConfirmOpen(false)
          setMobileCartOpen(false)
          toast.success('Cart cleared')
        }}
      />

      {creatingDraft ? (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-forest-950 px-4 py-2 text-[12px] font-medium text-white shadow-pop">
          <span className="inline-flex items-center gap-2">
            <Spinner className="h-3.5 w-3.5 text-white" /> Preparing server bill…
          </span>
        </div>
      ) : null}
    </div>
  )
}
