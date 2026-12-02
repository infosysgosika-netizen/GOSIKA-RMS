import { describe, expect, it, beforeEach } from 'vitest'
import { calculateTotals, usePosCart } from './store'

describe('POS Cart & Totals', () => {
  beforeEach(() => {
    usePosCart.getState().clearCart()
  })

  it('merges identical cart items and separates items with different modifiers or notes', () => {
    const store = usePosCart.getState()
    store.addItem({
      productId: 1,
      productName: 'Chicken Momo',
      imageUrl: null,
      basePrice: 320,
      unitPrice: 320,
      quantity: 1,
      taxRate: 13,
      modifiers: [],
      notes: '',
    })
    store.addItem({
      productId: 1,
      productName: 'Chicken Momo',
      imageUrl: null,
      basePrice: 320,
      unitPrice: 320,
      quantity: 2,
      taxRate: 13,
      modifiers: [],
      notes: '',
    })
    store.addItem({
      productId: 1,
      productName: 'Chicken Momo',
      imageUrl: null,
      basePrice: 320,
      unitPrice: 320,
      quantity: 1,
      taxRate: 13,
      modifiers: [],
      notes: 'Extra spicy',
    })

    const items = usePosCart.getState().items
    expect(items).toHaveLength(2)
    expect(items[0].quantity).toBe(3)
    expect(items[1].quantity).toBe(1)
  })

  it('computes subtotal, percentage discount, tax, and service charge accurately', () => {
    const totals = calculateTotals(
      [
        {
          key: 'a',
          productId: 1,
          productName: 'Pizza',
          imageUrl: null,
          basePrice: 1000,
          unitPrice: 1000,
          quantity: 1,
          taxRate: 13,
          modifiers: [],
          notes: '',
        },
      ],
      { type: 'percent', value: 10 },
      5,
      false,
    )

    expect(totals.subtotal).toBe(1000)
    expect(totals.discount).toBe(100)
    expect(totals.taxableBase).toBe(900)
    expect(totals.tax).toBe(117)
    expect(totals.serviceCharge).toBe(45)
    expect(totals.total).toBe(1062)
  })
})
