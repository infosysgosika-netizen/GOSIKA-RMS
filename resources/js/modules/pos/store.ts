import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Order, OrderType } from '@/types'
import type {
  CartDiscount,
  CartItem,
  CartItemInput,
  CartModifier,
  CartTotals,
  PosDiscountType,
  StoredReceipt,
} from '@/modules/pos/types'

const CART_STORAGE_KEY = 'gosika-pos-cart'

function makeKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function round2(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100
}

function modifierSignature(modifiers: CartModifier[]): string {
  return modifiers
    .map((modifier) => modifier.optionId)
    .slice()
    .sort((a, b) => a - b)
    .join(',')
}

export function calculateTotals(
  items: CartItem[],
  discount: CartDiscount,
  serviceChargeRate = 0,
  taxInclusive = false,
): CartTotals {
  const subtotal = round2(
    items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
  )
  const rawDiscount =
    discount.type === 'percent'
      ? (subtotal * Math.min(Math.max(discount.value, 0), 100)) / 100
      : Math.max(discount.value, 0)
  const discountValue = round2(Math.min(rawDiscount, subtotal))
  const taxableBase = round2(subtotal - discountValue)
  const ratio = subtotal > 0 ? taxableBase / subtotal : 0

  let tax = 0
  items.forEach((item) => {
    const rate = Number(item.taxRate) || 0
    if (rate <= 0) return
    const line = item.unitPrice * item.quantity * ratio
    tax += taxInclusive ? line - line / (1 + rate / 100) : line * (rate / 100)
  })
  tax = round2(tax)

  const serviceCharge = round2(taxableBase * (Math.max(serviceChargeRate, 0) / 100))
  const total = round2(
    taxInclusive ? taxableBase + serviceCharge : taxableBase + tax + serviceCharge,
  )

  return {
    subtotal,
    discount: discountValue,
    taxableBase,
    tax,
    serviceCharge,
    total,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
  }
}

interface PosCartState {
  orderType: OrderType
  tableId: number | null
  tableLabel: string | null
  customerName: string
  customerPhone: string
  items: CartItem[]
  notes: string
  discount: CartDiscount
  currentOrderId: number | null
  currentOrderNumber: string | null
  lastReceipt: StoredReceipt | null

  addItem: (item: CartItemInput) => void
  updateQuantity: (key: string, quantity: number) => void
  removeItem: (key: string) => void
  setItemNote: (key: string, note: string) => void
  setOrderType: (type: OrderType) => void
  setTable: (tableId: number | null, tableLabel?: string | null) => void
  setCustomer: (name: string, phone: string) => void
  setDiscount: (type: PosDiscountType, value: number) => void
  setOrderNotes: (notes: string) => void
  setCurrentOrder: (id: number | null, orderNumber?: string | null) => void
  loadOrder: (order: Order) => void
  clearCart: () => void
  setLastReceipt: (receipt: StoredReceipt) => void
}

const initialCart = {
  orderType: 'dine_in' as OrderType,
  tableId: null as number | null,
  tableLabel: null as string | null,
  customerName: '',
  customerPhone: '',
  items: [] as CartItem[],
  notes: '',
  discount: { type: 'amount', value: 0 } as CartDiscount,
  currentOrderId: null as number | null,
  currentOrderNumber: null as string | null,
}

/** Every cart edit invalidates the server draft referenced by `currentOrderId`. */
function invalidateDraft() {
  return { currentOrderId: null, currentOrderNumber: null }
}

export const usePosCart = create<PosCartState>()(
  persist(
    (set) => ({
      ...initialCart,
      lastReceipt: null,

      addItem: (item) =>
        set((state) => {
          const signature = `${item.productId}|${item.variantId ?? ''}|${modifierSignature(
            item.modifiers,
          )}|${(item.notes ?? '').trim().toLowerCase()}|${item.unitPrice}`
          const existing = state.items.find((line) => {
            const lineSignature = `${line.productId}|${line.variantId ?? ''}|${modifierSignature(
              line.modifiers,
            )}|${(line.notes ?? '').trim().toLowerCase()}|${line.unitPrice}`
            return lineSignature === signature
          })
          if (existing) {
            return {
              ...invalidateDraft(),
              items: state.items.map((line) =>
                line.key === existing.key
                  ? { ...line, quantity: Math.min(99, line.quantity + item.quantity) }
                  : line,
              ),
            }
          }
          return {
            ...invalidateDraft(),
            items: [...state.items, { ...item, key: makeKey() }],
          }
        }),

      updateQuantity: (key, quantity) =>
        set((state) => ({
          ...invalidateDraft(),
          items: state.items.map((line) =>
            line.key === key
              ? {
                  ...line,
                  quantity: Math.max(1, Math.min(99, Math.floor(quantity) || 1)),
                }
              : line,
          ),
        })),

      removeItem: (key) =>
        set((state) => ({
          ...invalidateDraft(),
          items: state.items.filter((line) => line.key !== key),
        })),

      setItemNote: (key, note) =>
        set((state) => ({
          ...invalidateDraft(),
          items: state.items.map((line) =>
            line.key === key ? { ...line, notes: note } : line,
          ),
        })),

      setOrderType: (type) =>
        set((state) => ({
          ...invalidateDraft(),
          orderType: type,
          ...(type !== 'dine_in' ? { tableId: null, tableLabel: null } : {}),
        })),

      setTable: (tableId, tableLabel = null) =>
        set({ ...invalidateDraft(), tableId, tableLabel }),

      setCustomer: (name, phone) =>
        set({ ...invalidateDraft(), customerName: name, customerPhone: phone }),

      setDiscount: (type, value) =>
        set({
          discount: {
            type,
            value: Math.max(0, type === 'percent' ? Math.min(value, 100) : value),
          },
        }),

      setOrderNotes: (notes) => set({ ...invalidateDraft(), notes }),

      setCurrentOrder: (id, orderNumber = null) =>
        set({ currentOrderId: id, currentOrderNumber: orderNumber }),

      loadOrder: (order) =>
        set({
          orderType: order.type,
          tableId: order.table?.id ?? null,
          tableLabel: order.table
            ? order.table.name || `Table ${order.table.number}`
            : null,
          customerName: order.customer?.name ?? '',
          customerPhone: order.customer?.phone ?? '',
          notes: order.notes ?? '',
          discount: { type: 'amount', value: 0 },
          currentOrderId: order.id,
          currentOrderNumber: order.order_number,
          items: (order.items ?? []).map((item) => {
            const modifiers: CartModifier[] = (item.modifiers ?? []).map(
              (modifier) => ({
                optionId: modifier.id,
                groupId: 0,
                groupName: '',
                name: modifier.name,
                price: Number(modifier.price) || 0,
                quantity: modifier.quantity || 1,
              }),
            )
            const modifiersTotal = modifiers.reduce(
              (sum, modifier) => sum + modifier.price * (modifier.quantity ?? 1),
              0,
            )
            const unitPrice =
              item.quantity > 0
                ? Number(item.total) / item.quantity
                : Number(item.unit_price) + modifiersTotal
            return {
              key: `order-${order.id}-${item.id}`,
              productId: item.product_id ?? 0,
              productName: item.product_name,
              imageUrl: item.image_url ?? null,
              variantName: item.variant_name,
              basePrice: Math.max(0, unitPrice - modifiersTotal),
              unitPrice,
              quantity: item.quantity,
              taxRate: 0,
              modifiers,
              notes: item.notes ?? '',
            }
          }),
        }),

      clearCart: () => set({ ...initialCart }),

      setLastReceipt: (receipt) => set({ lastReceipt: receipt }),
    }),
    {
      name: CART_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({
        orderType: state.orderType,
        tableId: state.tableId,
        tableLabel: state.tableLabel,
        customerName: state.customerName,
        customerPhone: state.customerPhone,
        items: state.items,
        notes: state.notes,
        discount: state.discount,
        currentOrderId: state.currentOrderId,
        currentOrderNumber: state.currentOrderNumber,
        lastReceipt: state.lastReceipt,
      }),
    },
  ),
)
