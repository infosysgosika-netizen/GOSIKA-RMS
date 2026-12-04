// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import QRCode from 'qrcode'
import { TableCard } from '@/modules/tables/components/TableCard'
import type { TableRecord } from '@/modules/tables/types'

vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn(async (url: string) => `data:image/png;base64,${url}`),
  },
}))

function table(id: number, number: string, qrUrl: string): TableRecord {
  return {
    id,
    dining_area_id: 1,
    number,
    name: `Table ${number}`,
    capacity: 4,
    status: 'available',
    qr_url: qrUrl,
  }
}

describe('TableCard', () => {
  it('renders a distinct QR image for each table link', async () => {
    const firstUrl = 'https://restaurant.example/menu/restaurant/branch/first-token'
    const secondUrl = 'https://restaurant.example/menu/restaurant/branch/second-token'

    render(
      <>
        <TableCard table={table(1, '1', firstUrl)} currency="NPR" onClick={vi.fn()} />
        <TableCard table={table(2, '2', secondUrl)} currency="NPR" onClick={vi.fn()} />
      </>,
    )

    await waitFor(() => {
      expect(screen.getAllByRole('img', { name: /unique qr code/i })).toHaveLength(2)
    })

    const qrImages = screen.getAllByRole('img', { name: /unique qr code/i })
    expect(qrImages[0]).toHaveAttribute('src', `data:image/png;base64,${firstUrl}`)
    expect(qrImages[1]).toHaveAttribute('src', `data:image/png;base64,${secondUrl}`)
    expect(QRCode.toDataURL).toHaveBeenCalledWith(firstUrl, expect.any(Object))
    expect(QRCode.toDataURL).toHaveBeenCalledWith(secondUrl, expect.any(Object))
  })
})
