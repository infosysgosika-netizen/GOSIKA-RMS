import { describe, expect, it } from 'vitest'
import { normalizeKitchenOrders } from './api'

describe('Kitchen Display normalization', () => {
  it('groups grouped backend kitchen buckets into new, preparing, and ready columns', () => {
    const data = normalizeKitchenOrders({
      new: [
        {
          id: 10,
          order_number: 'ORD-10',
          status: 'pending',
          type: 'dine_in',
          items: [{
            id: 1,
            product_name: 'Chicken Momo',
            image_url: '/images/product-photos/chicken-momo.jpg',
            quantity: 2,
            station: 'kitchen',
          }],
          created_at: '2026-12-02T10:00:00Z',
        },
      ],
      preparing: [
        {
          id: 11,
          order_number: 'ORD-11',
          status: 'preparing',
          type: 'takeaway',
          items: [{ id: 2, product_name: 'Cappuccino', quantity: 1, station: 'bar' }],
          created_at: '2026-12-02T10:02:00Z',
        },
      ],
      ready: [
        {
          id: 12,
          order_number: 'ORD-12',
          status: 'ready',
          type: 'qr',
          items: [{ id: 3, product_name: 'Dal Bhat Set', quantity: 1, station: 'kitchen' }],
          created_at: '2026-12-02T10:05:00Z',
        },
      ],
      average_prep_minutes: 14.5,
    })

    expect(data.columns.new).toHaveLength(1)
    expect(data.columns.new[0].items[0].image_url).toBe('/images/product-photos/chicken-momo.jpg')
    expect(data.columns.preparing).toHaveLength(1)
    expect(data.columns.ready).toHaveLength(1)
    expect(data.averagePrepMinutes).toBe(14.5)
  })
})
