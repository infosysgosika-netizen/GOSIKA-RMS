// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { classifyPosViewport } from '@/modules/pos/hooks/usePosViewport'
import { usePosCart } from '@/modules/pos/store'
import { useAuthStore } from '@/stores/auth-store'
import PosPage from '@/modules/pos/pages/PosPage'
import { posApi } from '@/modules/pos/api'
import type { PosMenuResponse } from '@/modules/pos/types'
import type { AuthUser, Order, RestaurantTable } from '@/types'

vi.mock('@/modules/pos/api', () => ({
  posApi: {
    menu: vi.fn(),
    tables: vi.fn(),
    heldOrders: vi.fn(),
    openOrders: vi.fn(),
    createOrder: vi.fn(),
    getOrder: vi.fn(),
    holdOrder: vi.fn(),
    resumeOrder: vi.fn(),
    checkout: vi.fn(),
    discardHeld: vi.fn(),
  },
}))

const mockMenu: PosMenuResponse = {
  tax_inclusive: false,
  service_charge_rate: 10,
  categories: [
    {
      id: 1,
      name: 'Momo & Dumplings',
      products: [
        {
          id: 101,
          category_id: 1,
          name: 'Steam Chicken Momo',
          sku: 'MOMO-01',
          barcode: null,
          description: null,
          image_url: null,
          price: 320,
          cost_price: 120,
          tax_rate: 13,
          is_available: true,
          track_stock: false,
          preparation_time: 12,
          variants: [],
          modifiers: [],
          is_featured: true,
        },
        {
          id: 102,
          category_id: 1,
          name: 'Jhol Veg Momo',
          sku: 'MOMO-02',
          barcode: null,
          description: null,
          image_url: null,
          price: 260,
          cost_price: 90,
          tax_rate: 13,
          is_available: true,
          track_stock: false,
          preparation_time: 10,
          variants: [
            { id: 1, name: 'Half (6 pcs)', sku: null, price: 180, cost_price: 60, is_default: true, is_available: true },
            { id: 2, name: 'Full (10 pcs)', sku: null, price: 260, cost_price: 90, is_available: true },
          ],
          modifiers: [
            {
              id: 11,
              name: 'Spice Level',
              type: 'single',
              is_required: true,
              options: [
                { id: 111, name: 'Medium', price: 0, is_default: true, is_available: true },
                { id: 112, name: 'Extra Spicy', price: 20, is_available: true },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 2,
      name: 'Beverages',
      products: [
        {
          id: 201,
          category_id: 2,
          name: 'Masala Chiya',
          sku: 'DRK-01',
          barcode: null,
          description: null,
          image_url: null,
          price: 90,
          cost_price: 20,
          tax_rate: 13,
          is_available: true,
          track_stock: false,
          preparation_time: 4,
          variants: [],
          modifiers: [],
        },
        {
          id: 202,
          category_id: 2,
          name: 'Fresh Lime Soda',
          sku: 'DRK-02',
          barcode: null,
          description: null,
          image_url: null,
          price: 140,
          cost_price: 30,
          tax_rate: 13,
          is_available: false,
          track_stock: false,
          preparation_time: 3,
          variants: [],
          modifiers: [],
        },
      ],
    },
  ],
}

const mockTables: RestaurantTable[] = [
  {
    id: 1,
    dining_area_id: 1,
    number: 'T1',
    name: 'Table 1',
    capacity: 4,
    status: 'available',
  },
]

const mockUser: AuthUser = {
  id: 1,
  name: 'Aarav Sharma',
  email: 'owner@spicegarden.test',
  is_platform_admin: false,
  tenant_id: 1,
  tenant: {
    id: 1,
    uuid: 't-1',
    name: 'Spice Garden',
    slug: 'spice-garden',
    currency: 'NPR',
    timezone: 'Asia/Kathmandu',
    status: 'active',
  },
  branches: [{ id: 1, name: 'Spice Garden · Thamel', code: 'THM', is_active: true }],
  roles: ['owner'],
  permissions: ['*'],
  active_branch_id: 1,
}

function setViewportSize(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width })
  Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: height })
  window.dispatchEvent(new Event('resize'))
}

function renderPos() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PosPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('POS Responsive Viewport Classification', () => {
  it.each([
    [320, 568, 'mobile-portrait', false, false],
    [360, 640, 'mobile-portrait', false, false],
    [390, 844, 'mobile-portrait', false, false],
    [412, 915, 'mobile-portrait', false, false],
    [667, 375, 'mobile-landscape', true, true],
    [844, 390, 'mobile-landscape', true, true],
    [768, 1024, 'tablet-portrait', false, false],
    [1024, 768, 'tablet-landscape', true, true],
    [1280, 800, 'desktop', true, true],
    [1920, 1080, 'desktop', true, true],
  ] as const)(
    'classifies %ix%i as %s (persistentCart=%s, categorySidebar=%s)',
    (w, h, expectedMode, expectedCart, expectedSidebar) => {
      const vp = classifyPosViewport(w, h)
      expect(vp.mode).toBe(expectedMode)
      expect(vp.showPersistentCart).toBe(expectedCart)
      expect(vp.showCategorySidebar).toBe(expectedSidebar)
    },
  )
})

describe('PosPage Responsive Behavior', () => {
  afterEach(() => {
    cleanup()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    usePosCart.getState().clearCart()
    useAuthStore.setState({ token: 'test-token', user: mockUser, activeBranchId: 1 })
    vi.mocked(posApi.menu).mockResolvedValue(mockMenu)
    vi.mocked(posApi.tables).mockResolvedValue(mockTables)
    vi.mocked(posApi.heldOrders).mockResolvedValue([])
    vi.mocked(posApi.openOrders).mockResolvedValue([])
  })

  it('renders mobile portrait bottom bar, opens cart sheet, and preserves cart across orientation change', async () => {
    setViewportSize(390, 844)
    renderPos()

    await screen.findByText('Steam Chicken Momo')

    // Mobile portrait shows bottom cart bar, not persistent right aside
    expect(screen.queryByRole('complementary', { name: 'Order cart' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Open cart, 0 items/i })).toBeInTheDocument()

    // Add item
    fireEvent.click(screen.getByRole('button', { name: /Steam Chicken Momo/i }))

    // Selected quantity badge appears on product card
    await waitFor(() => {
      expect(screen.getByTestId('product-qty-101')).toHaveTextContent('×1')
    })

    // Open mobile cart bottom sheet
    fireEvent.click(screen.getByRole('button', { name: /Open cart, 1 items/i }))
    const cartDialog = await screen.findByRole('dialog', { name: 'Order cart' })
    expect(cartDialog).toBeInTheDocument()

    // Increase quantity inside cart
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }))
    expect(usePosCart.getState().items[0].quantity).toBe(2)

    // Rotate to mobile landscape (844x390)
    act(() => {
      setViewportSize(844, 390)
    })

    // Persistent cart & left category sidebar appear; mobile sheet closes; cart items remain intact!
    await waitFor(() => {
      expect(screen.getByRole('complementary', { name: 'Order cart' })).toBeInTheDocument()
      expect(screen.getByRole('complementary', { name: 'Menu categories' })).toBeInTheDocument()
      expect(screen.queryByRole('dialog', { name: 'Order cart' })).not.toBeInTheDocument()
    })

    expect(usePosCart.getState().items).toHaveLength(1)
    expect(usePosCart.getState().items[0].quantity).toBe(2)
    expect(screen.getByTestId('product-qty-101')).toHaveTextContent('×2')
  })

  it('supports modifiers, category filtering, and prevents duplicate order submission', async () => {
    setViewportSize(1280, 800)
    usePosCart.getState().setTable(1, 'Table 1')

    let resolveCreate: (order: Order) => void
    const pendingCreate = new Promise<Order>((resolve) => {
      resolveCreate = resolve
    })
    vi.mocked(posApi.createOrder).mockReturnValue(pendingCreate)

    renderPos()
    await screen.findByText('Jhol Veg Momo')

    // Filter to Beverages category via left sidebar
    const categoryNav = screen.getByRole('complementary', { name: 'Menu categories' })
    fireEvent.click(categoryNav.querySelector('button:nth-of-type(3)')!)
    expect(screen.getByText('Masala Chiya')).toBeInTheDocument()
    expect(screen.queryByText('Steam Chicken Momo')).not.toBeInTheDocument()

    // Switch back to All items
    fireEvent.click(categoryNav.querySelector('button:nth-of-type(1)')!)
    expect(screen.getByText('Jhol Veg Momo')).toBeInTheDocument()

    // Open modifier dialog for Jhol Veg Momo
    fireEvent.click(screen.getByRole('button', { name: /Jhol Veg Momo/i }))
    expect(await screen.findByText(/Size \/ variant/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Full \(10 pcs\)/i }))
    fireEvent.click(screen.getByRole('button', { name: /Extra Spicy/i }))
    fireEvent.click(screen.getByRole('button', { name: /Add to order/i }))

    await waitFor(() => {
      expect(usePosCart.getState().items).toHaveLength(1)
      expect(usePosCart.getState().items[0].unitPrice).toBe(280)
    })

    // Rapid double click on Pay now should only invoke createOrder once
    const payBtn = screen.getByRole('button', { name: /Pay now/i })
    fireEvent.click(payBtn)
    fireEvent.click(payBtn)

    await waitFor(() => {
      expect(posApi.createOrder).toHaveBeenCalledTimes(1)
    })

    // Resolve order creation so checkout dialog opens cleanly
    act(() => {
      resolveCreate!({
        id: 500,
        order_number: 'ORD-500',
        branch_id: 1,
        type: 'dine_in',
        status: 'pending',
        payment_status: 'unpaid',
        subtotal: 280,
        discount_amount: 0,
        tax_amount: 36.4,
        service_charge: 28,
        total: 344.4,
        paid_amount: 0,
        notes: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        items: [],
      })
    })

    expect(await screen.findByText('Take payment')).toBeInTheDocument()
  })
})
