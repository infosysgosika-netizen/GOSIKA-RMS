import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Barcode, Printer, QrCode } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, CardContent, Input, PageHeader } from '@/components/ui'
import { getPaginated } from '@/lib/api/client'
import { printBarcodeLabels } from '@/lib/barcode-label-print'
import { useAuthStore } from '@/stores/auth-store'

interface LabelProduct {
  id: number
  name: string
  sku?: string | null
  barcode?: string | null
  price: number
}

export default function BarcodeLabelsPage() {
  const businessName = useAuthStore((s) => s.user?.tenant?.name ?? 'GOSIKA Business')
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const [search, setSearch] = useState('')
  const [mode, setMode] = useState<'barcode' | 'qr'>('barcode')
  const [format, setFormat] = useState<'CODE128' | 'EAN13' | 'EAN8' | 'UPC'>('CODE128')
  const [copies, setCopies] = useState('1')

  const productsQuery = useQuery({
    queryKey: ['barcode-labels', search],
    queryFn: () =>
      getPaginated<LabelProduct>('/products', {
        search: search || undefined,
        per_page: 50,
      }).then((r) => r.data ?? []),
  })

  const handlePrint = async (product: LabelProduct) => {
    const code = product.barcode || product.sku || `PRD-${product.id}`
    try {
      await printBarcodeLabels([
        {
          businessName,
          productName: product.name,
          sku: product.sku,
          barcode: code,
          price: Number(product.price),
          currency,
          format,
          mode,
          copies: Number(copies || 1),
        },
      ])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not print label')
    }
  }

  const products = productsQuery.data ?? []

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Barcode & QR Labels"
        description="Generate and print product barcode or QR code labels for shelves and packaging."
      />

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-4">
          <Input
            placeholder="Search products or SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'barcode' | 'qr')}
            className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="barcode">Barcode (1D)</option>
            <option value="qr">QR Code (2D)</option>
          </select>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as typeof format)}
            disabled={mode === 'qr'}
            className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50"
          >
            <option value="CODE128">Code 128</option>
            <option value="EAN13">EAN-13</option>
            <option value="EAN8">EAN-8</option>
            <option value="UPC">UPC-A</option>
          </select>
          <Input
            type="number"
            min="1"
            max="200"
            value={copies}
            onChange={(e) => setCopies(e.target.value)}
            placeholder="Copies"
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">SKU</th>
                <th className="px-4 py-3 font-medium">Barcode Value</th>
                <th className="px-4 py-3 text-right font-medium">Price</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-canvas/40">
                  <td className="px-4 py-3 font-medium text-ink">{p.name}</td>
                  <td className="px-4 py-3 text-muted">{p.sku || '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">
                    {p.barcode || p.sku || `PRD-${p.id}`}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-ink">
                    {currency} {Number(p.price).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="secondary" onClick={() => handlePrint(p)}>
                      {mode === 'qr' ? <QrCode className="h-3.5 w-3.5" /> : <Barcode className="h-3.5 w-3.5" />}
                      <Printer className="h-3.5 w-3.5" /> Print
                    </Button>
                  </td>
                </tr>
              ))}
              {products.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted">
                    No products found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
