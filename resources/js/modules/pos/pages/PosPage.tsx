import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bike,
  Check,
  ChefHat,
  CircleAlert,
  LayoutGrid,
  Pause,
  ReceiptText,
  SearchX,
  ShoppingBag,
  ShoppingCart,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { SearchInput } from '@/components/ui/search-input'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
import { usePosViewport } from '@/modules/pos/hooks/usePosViewport'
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
  const viewport = usePosViewport()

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
  const setOrderType = usePosCart((state) => state.setOrderType)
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

  const creatingDraftRef = useRef(false)
  const searchContainerRef = useRef<HTMLDivElement>(null)
  const drawerOpen = mobileCartOpen && !viewport.showPersistentCart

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

  const categories = useMemo(() => menuQuery.data?.categories ?? [], [menuQuery.data?.categories])
  const serviceChargeRate = menuQuery.data?.service_charge_rate ?? 0
  const taxInclusive = menuQuery.data?.tax_inclusive ?? false

  const totals = useMemo(
    () => calculateTotals(items, discount, serviceChargeRate, taxInclusive),
    [items, discount, serviceChargeRate, taxInclusive],
  )

  const cartQuantityByProduct = useMemo(() => {
    const map = new Map<number, number>()
    for (const item of items) {
      map.set(item.productId, (map.get(item.productId) ?? 0) + item.quantity)
    }
    return map
  }, [items])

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

  const handleProductSelect = useCallback(
    (product: Product) => {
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
    },
    [addItem, canCreate],
  )

  const handleTableSelect = (table: RestaurantTable) => {
    setTable(table.id, table.name || `Table ${table.number}`)
    toast.success(`Table ${table.number} selected`, { duration: 1200 })
  }

  const handlePayNow = async () => {
    if (creatingDraftRef.current) return
    if (!validateOrder()) return
    creatingDraftRef.current = true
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
      creatingDraftRef.current = false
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
    if (holdMutation.isPending || creatingDraftRef.current) return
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
  useEffect(() => {
    shortcutRef.current = { hold: handleHold, pay: handlePayNow, locked: anyModalOpen }
  })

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

  const isCompactLandscape = viewport.isCompactLandscape
  const isNarrowPhone = viewport.mode === 'mobile-portrait' && viewport.width <= 350

  const gridClasses = useMemo(() => {
    if (viewport.mode === 'mobile-portrait') {
      return isNarrowPhone ? 'grid-cols-1 gap-2' : 'grid-cols-2 gap-2.5'
    }
    if (viewport.mode === 'mobile-landscape') {
      return 'grid-cols-2 min-[800px]:grid-cols-3 gap-2'
    }
    if (viewport.mode === 'tablet-portrait') {
      return 'grid-cols-3 gap-3'
    }
    if (viewport.mode === 'tablet-landscape') {
      return 'grid-cols-2 min-[900px]:grid-cols-3 gap-3'
    }
    return 'grid-cols-3 2xl:grid-cols-4 min-[1700px]:grid-cols-5 gap-3'
  }, [isNarrowPhone, viewport.mode])

  const cardDensity = isNarrowPhone ? 'row' : isCompactLandscape ? 'compact' : 'default'

  const categorySidebarWidth = useMemo(() => {
    if (viewport.mode === 'mobile-landscape') return 'w-[112px] min-[760px]:w-[132px]'
    if (viewport.mode === 'tablet-landscape') return 'w-[168px]'
    return 'w-[200px] xl:w-[220px]'
  }, [viewport.mode])

  const cartAsideWidth = useMemo(() => {
    if (viewport.mode === 'mobile-landscape') return 'w-[240px] min-[760px]:w-[270px]'
    if (viewport.mode === 'tablet-landscape') return 'w-[344px]'
    return 'w-[390px] xl:w-[420px]'
  }, [viewport.mode])

  return (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      <div className="flex min-h-0 flex-1">
        {/* Left category sidebar for landscape / tablet-landscape / desktop */}
        {viewport.showCategorySidebar ? (
          <aside
            aria-label="Menu categories"
            className={cn(
              'flex shrink-0 flex-col border-r border-line bg-surface',
              categorySidebarWidth,
            )}
          >
            {!isCompactLandscape ? (
              <div className="shrink-0 border-b border-line px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Categories
                </p>
              </div>
            ) : null}
            <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-1.5 scrollbar-thin sm:p-2">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                aria-pressed={activeCategory === 'all'}
                className={cn(
                  'flex w-full items-center justify-between gap-1.5 rounded-lg text-left font-semibold transition-colors',
                  isCompactLandscape ? 'min-h-[38px] px-2 py-1.5 text-[11px]' : 'min-h-[44px] px-2.5 py-2 text-[12px]',
                  activeCategory === 'all'
                    ? 'bg-forest text-white shadow-sm'
                    : 'text-ink hover:bg-canvas hover:text-forest',
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <UtensilsCrossed className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">All items</span>
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                    activeCategory === 'all' ? 'bg-white/20 text-white' : 'bg-canvas text-muted',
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
                      'flex w-full items-center justify-between gap-1.5 rounded-lg text-left font-semibold transition-colors',
                      isCompactLandscape
                        ? 'min-h-[38px] px-2 py-1.5 text-[11px]'
                        : 'min-h-[44px] px-2.5 py-2 text-[12px]',
                      active
                        ? 'bg-forest text-white shadow-sm'
                        : 'text-ink hover:bg-canvas hover:text-forest',
                    )}
                  >
                    <span className="truncate">{category.name}</span>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                        active ? 'bg-white/20 text-white' : 'bg-canvas text-muted',
                      )}
                    >
                      {category.products.length}
                    </span>
                  </button>
                )
              })}
            </nav>
          </aside>
        ) : null}

        {/* Catalog */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div
            className={cn(
              'shrink-0 border-b border-line bg-surface/95 backdrop-blur',
              isCompactLandscape ? 'px-2.5 py-1.5' : 'px-2.5 py-2 sm:px-4 sm:py-2.5',
            )}
          >
            <div className={cn('flex items-center gap-1.5 sm:gap-2', isNarrowPhone && 'flex-wrap')}>
              <div ref={searchContainerRef} className={cn('min-w-0 flex-1', isNarrowPhone && 'basis-full')}>
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder={isCompactLandscape ? 'Search menu…' : 'Search products, SKU or barcode…'}
                  aria-label="Search menu"
                  className={isCompactLandscape ? 'h-9 text-xs' : 'h-10'}
                />
              </div>

              {!viewport.showPersistentCart ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="Select table or order type"
                      className={cn(
                        'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors',
                        orderType === 'dine_in' && !tableId
                          ? 'border-dashed border-accent/50 bg-accent-50 text-accent-700'
                          : 'border-forest/25 bg-soft/60 text-forest',
                      )}
                    >
                      {orderType === 'dine_in' ? (
                        <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                      ) : orderType === 'takeaway' ? (
                        <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Bike className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="max-w-[72px] truncate sm:max-w-[110px]">
                        {orderType === 'dine_in'
                          ? tableId
                            ? tableLabel || `T${tableId}`
                            : 'Table'
                          : orderType === 'takeaway'
                            ? 'Takeaway'
                            : 'Delivery'}
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuLabel>Order type &amp; table</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => {
                        setOrderType('dine_in')
                        setTablePickerOpen(true)
                      }}
                      className="min-h-[42px]"
                    >
                      <LayoutGrid className="h-4 w-4 text-forest" />
                      <span className="flex-1 truncate">
                        {tableId ? `Dine-in · ${tableLabel || `Table #${tableId}`}` : 'Dine-in · Pick table'}
                      </span>
                      {orderType === 'dine_in' ? <Check className="h-3.5 w-3.5 text-forest" /> : null}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setOrderType('takeaway')}
                      className="min-h-[42px]"
                    >
                      <ShoppingBag className="h-4 w-4 text-muted" />
                      <span className="flex-1">Takeaway</span>
                      {orderType === 'takeaway' ? <Check className="h-3.5 w-3.5 text-forest" /> : null}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setOrderType('delivery')}
                      className="min-h-[42px]"
                    >
                      <Bike className="h-4 w-4 text-muted" />
                      <span className="flex-1">Delivery</span>
                      {orderType === 'delivery' ? <Check className="h-3.5 w-3.5 text-forest" /> : null}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}

              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setHeldOpen(true)}
                  aria-label={`Held orders (${heldOrders.length})`}
                  className={cn(
                    isCompactLandscape ? 'h-9 px-2' : 'h-10 px-2.5 sm:px-3',
                  )}
                >
                  <Pause className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Held</span>
                  <Badge variant={heldOrders.length ? 'warning' : 'neutral'}>
                    {heldOrders.length}
                  </Badge>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setOpenBillsOpen(true)}
                  aria-label={`Open bills (${openBills.length})`}
                  className={cn(
                    isCompactLandscape ? 'h-9 px-2' : 'h-10 px-2.5 sm:px-3',
                  )}
                >
                  <ReceiptText className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Open bills</span>
                  <Badge variant={openBills.length ? 'accent' : 'neutral'}>
                    {openBills.length}
                  </Badge>
                </Button>
              </div>
            </div>

            {/* Horizontal category chips for portrait screens */}
            {!viewport.showCategorySidebar ? (
              <div
                role="region"
                aria-label="Menu categories"
                className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-0.5"
              >
                <button
                  type="button"
                  onClick={() => setActiveCategory('all')}
                  aria-pressed={activeCategory === 'all'}
                  className={cn(
                    'inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition-colors',
                    activeCategory === 'all'
                      ? 'border-forest bg-forest text-white'
                      : 'border-line bg-surface text-muted hover:border-forest/30 hover:text-forest',
                  )}
                >
                  <UtensilsCrossed className="h-3.5 w-3.5" />
                  All
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px]',
                      activeCategory === 'all' ? 'bg-white/20 text-white' : 'bg-canvas text-muted',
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
                        'inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition-colors',
                        active
                          ? 'border-forest bg-forest text-white'
                          : 'border-line bg-surface text-muted hover:border-forest/30 hover:text-forest',
                      )}
                    >
                      {category.name}
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0.5 text-[10px]',
                          active ? 'bg-white/20 text-white' : 'bg-canvas text-muted',
                        )}
                      >
                        {category.products.length}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>

          <div
            className={cn(
              'min-h-0 flex-1 overflow-y-auto scrollbar-thin',
              isCompactLandscape ? 'px-2.5 py-2.5' : 'px-2.5 py-3 sm:px-4 sm:py-4',
            )}
          >
            {!canCreate ? (
              <div className="mb-3 flex items-start gap-2 rounded-xl border border-accent/30 bg-accent-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-accent-700">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                Your role can browse the menu but cannot create orders. Ask a manager for the
                <span className="mx-1 font-semibold">orders.create</span> permission.
              </div>
            ) : null}

            {menuQuery.isLoading ? (
              <div className={cn('grid', gridClasses)}>
                {Array.from({ length: 8 }).map((_, index) => (
                  <div key={index} className="overflow-hidden rounded-xl border border-line bg-surface">
                    <Skeleton
                      className={cn(
                        'w-full rounded-none',
                        isCompactLandscape ? 'aspect-[16/9]' : 'aspect-[4/3]',
                      )}
                    />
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
                <div
                  className={cn(
                    'flex items-center justify-between gap-3',
                    isCompactLandscape ? 'mb-1.5' : 'mb-2.5',
                  )}
                >
                  <p className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                    {activeCategory === 'all'
                      ? 'All products'
                      : categories.find((category) => category.id === activeCategory)?.name}
                  </p>
                  <p className="shrink-0 text-[11px] text-muted">
                    {filteredProducts.length} item{filteredProducts.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className={cn('grid', gridClasses)}>
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      currency={currency}
                      cartQuantity={cartQuantityByProduct.get(product.id) ?? 0}
                      density={cardDensity}
                      disabled={!canCreate}
                      onSelect={handleProductSelect}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {viewport.mode === 'desktop' ? (
            <div className="flex shrink-0 items-center gap-4 border-t border-line bg-surface px-4 py-1.5">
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
          ) : null}
        </section>

        {/* Persistent cart sidebar on mobile-landscape (>=600w), tablet-landscape, and desktop */}
        {viewport.showPersistentCart ? (
          <aside
            aria-label="Order cart"
            className={cn('shrink-0 border-l border-line bg-surface', cartAsideWidth)}
          >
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
              holding={holdMutation.isPending}
              paying={creatingDraft}
              compact={isCompactLandscape}
            />
          </aside>
        ) : null}
      </div>

      {/* Mobile / Tablet Portrait bottom cart summary bar */}
      {!viewport.showPersistentCart ? (
        <div className="px-safe pb-[max(0.625rem,env(safe-area-inset-bottom))] flex shrink-0 items-center gap-2 border-t border-line bg-surface px-2.5 pt-2 sm:px-4">
          <Button
            type="button"
            variant="primary"
            onClick={() => setMobileCartOpen(true)}
            aria-label={`Open cart, ${totals.itemCount} items, total ${formatCurrency(totals.total, currency)}`}
            className="min-h-[48px] min-w-0 flex-1 justify-between px-3.5"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <ShoppingCart className="h-4 w-4 shrink-0" />
              <span className="truncate font-semibold">
                {totals.itemCount === 0
                  ? 'Cart is empty'
                  : `${totals.itemCount} item${totals.itemCount === 1 ? '' : 's'}`}
              </span>
              {orderType === 'dine_in' && tableLabel ? (
                <span className="hidden truncate rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-medium sm:inline">
                  {tableLabel}
                </span>
              ) : null}
            </span>
            <span className="shrink-0 font-bold tabular-nums">
              {formatCurrency(totals.total, currency)}
            </span>
          </Button>

          {items.length > 0 ? (
            <Button
              type="button"
              variant="accent"
              onClick={handlePayNow}
              loading={creatingDraft}
              disabled={!canCreate || holdMutation.isPending}
              className="min-h-[48px] shrink-0 px-3.5 font-semibold sm:px-5"
            >
              <Wallet className="h-4 w-4" />
              <span>Pay</span>
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Mobile bottom-sheet / Tablet drawer cart */}
      {drawerOpen ? (
        <div
          className={cn(
            'fixed inset-0 z-[60] flex',
            viewport.mode === 'tablet-portrait' ? 'justify-end' : 'items-end justify-center',
          )}
          role="dialog"
          aria-modal="true"
          aria-label="Order cart"
        >
          <button
            type="button"
            aria-label="Close cart"
            className="absolute inset-0 bg-forest-950/50 backdrop-blur-[2px]"
            onClick={() => setMobileCartOpen(false)}
          />
          <div
            className={cn(
              'relative flex flex-col overflow-hidden bg-surface shadow-pop',
              viewport.mode === 'tablet-portrait'
                ? 'h-full w-full max-w-md animate-slide-in-right border-l border-line'
                : 'h-[90dvh] max-h-[92dvh] w-full animate-slide-up rounded-t-2xl border-t border-line',
            )}
          >
            {viewport.mode !== 'tablet-portrait' ? (
              <div className="flex shrink-0 justify-center pt-2">
                <span className="h-1 w-10 rounded-full bg-line" aria-hidden />
              </div>
            ) : null}
            <div className="min-h-0 flex-1">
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
                holding={holdMutation.isPending}
                paying={creatingDraft}
                onClose={() => setMobileCartOpen(false)}
              />
            </div>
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
