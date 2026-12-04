import { describe, expect, it } from 'vitest'
import { normalizeOrderTracking, normalizePublicMenu } from './api'

describe('Public QR menu & tracking normalization', () => {
  it('flags invalid table tokens while keeping menu browsable', () => {
    const menu = normalizePublicMenu(
      {
        restaurant: { name: 'Spice Garden', slug: 'spice-garden', currency: 'NPR' },
        branch: { id: 1, name: 'Thamel', slug: 'thamel' },
        table: null,
        table_valid: false,
        categories: [{ id: 1, name: 'Starters' }],
        products: [{ id: 5, category_id: 1, name: 'Chicken Momo', price: 320, is_available: true }],
      },
      { restaurantSlug: 'spice-garden', branchSlug: 'thamel', tableToken: 'bad-token' },
    )

    expect(menu.tableInvalid).toBe(true)
    expect(menu.categories[0].products).toHaveLength(1)
  })

  it('normalizes public tracking payload safely', () => {
    const tracking = normalizeOrderTracking({
      order_number: 'ORD-2026-001',
      status: 'preparing',
      total: 640,
      subtotal: 566.37,
      tax_amount: 73.63,
      customer_name: 'Priya',
      restaurant: { name: 'Spice Garden' },
      branch: { name: 'Thamel' },
      items: [{
        id: 1,
        product_name: 'Chicken Momo',
        image_url: '/images/product-photos/chicken-momo.jpg',
        quantity: 2,
        unit_price: 320,
        total: 640,
      }],
    })

    expect(tracking.orderNumber).toBe('ORD-2026-001')
    expect(tracking.status).toBe('preparing')
    expect(tracking.customerName).toBe('Priya')
    expect(tracking.items).toHaveLength(1)
    expect(tracking.items[0].image_url).toBe('/images/product-photos/chicken-momo.jpg')
  })
})
