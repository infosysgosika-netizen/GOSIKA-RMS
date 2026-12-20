import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, Gift, History, TrendingDown } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Button, Card, CardContent, Input, PageHeader } from '@/components/ui'
import { getData, postData } from '@/lib/api/client'
import { useAuthStore } from '@/stores/auth-store'

interface PriceHistoryRow {
  id: number
  received_at: string
  receipt_no: string
  document_no: string
  product_name: string
  supplier_name: string | null
  received_qty: number | string
  unit_cost: number | string
}

interface ReorderRow {
  product_id: number
  product_name: string
  sku: string | null
  on_hand: number
  min_stock_level: number
  suggested_qty: number
  status: string
}

interface ExchangeRow {
  id: number
  exchange_no: string
  original_invoice_no: string
  customer_name: string | null
  exchange_type: string
  returned_amount: number | string
  replacement_amount: number | string
  price_difference: number | string
  created_at: string
}

interface CustomerOption {
  id: number
  name: string
}

export default function RetailOperationsPage() {
  const qc = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const [tab, setTab] = useState<'reorder' | 'prices' | 'exchanges' | 'loyalty'>('reorder')
  const [customerId, setCustomerId] = useState('')
  const [loyaltyType, setLoyaltyType] = useState<'earn' | 'redeem'>('earn')
  const [loyaltyPoints, setLoyaltyPoints] = useState('')

  const reorderQuery = useQuery({
    queryKey: ['retail', 'reorder'],
    queryFn: () => getData<ReorderRow[]>('/retail/reorder-suggestions'),
    enabled: tab === 'reorder',
  })

  const pricesQuery = useQuery({
    queryKey: ['retail', 'price-history'],
    queryFn: () => getData<{ data: PriceHistoryRow[] }>('/retail/purchase-price-history'),
    enabled: tab === 'prices',
  })

  const exchangesQuery = useQuery({
    queryKey: ['retail', 'exchanges'],
    queryFn: () => getData<{ data: ExchangeRow[] }>('/retail/exchanges'),
    enabled: tab === 'exchanges',
  })

  const customersQuery = useQuery({
    queryKey: ['retail', 'loyalty-customers'],
    queryFn: () => getData<{ data?: CustomerOption[] } | CustomerOption[]>('/customers', { per_page: 200 }),
    enabled: tab === 'loyalty',
  })

  const loyaltyQuery = useQuery({
    queryKey: ['retail', 'loyalty', customerId],
    queryFn: () =>
      getData<{ points_balance: number; entries: Array<{ id: number; entry_type: string; points: number; running_points: number; description: string; created_at: string }> }>(
        `/retail/loyalty/${customerId}`,
      ),
    enabled: tab === 'loyalty' && Boolean(customerId),
  })

  const loyaltyMut = useMutation({
    mutationFn: () =>
      postData(`/retail/loyalty/${customerId}`, {
        entry_type: loyaltyType,
        points: Number(loyaltyPoints),
      }),
    onSuccess: () => {
      toast.success('Loyalty points updated.')
      setLoyaltyPoints('')
      qc.invalidateQueries({ queryKey: ['retail', 'loyalty', customerId] })
    },
    onError: (e: Error) => toast.error(e.message || 'Could not update points'),
  })

  const customers: CustomerOption[] = Array.isArray(customersQuery.data)
    ? customersQuery.data
    : (customersQuery.data?.data ?? [])

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Retail Operations"
        description="Reorder alerts, historical purchase prices, size/colour exchanges, and customer loyalty points."
      />

      <div className="inline-flex flex-wrap rounded-lg border border-line bg-surface p-1 gap-1">
        <button type="button" onClick={() => setTab('reorder')} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${tab === 'reorder' ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}>
          <TrendingDown className="h-4 w-4" /> Reorder Alerts
        </button>
        <button type="button" onClick={() => setTab('prices')} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${tab === 'prices' ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}>
          <History className="h-4 w-4" /> Purchase Price History
        </button>
        <button type="button" onClick={() => setTab('exchanges')} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${tab === 'exchanges' ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}>
          <ArrowLeftRight className="h-4 w-4" /> Exchanges
        </button>
        <button type="button" onClick={() => setTab('loyalty')} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${tab === 'loyalty' ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}>
          <Gift className="h-4 w-4" /> Loyalty Points
        </button>
      </div>

      {tab === 'reorder' && (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">SKU</th>
                  <th className="px-4 py-3 text-right font-medium">On Hand</th>
                  <th className="px-4 py-3 text-right font-medium">Min Level</th>
                  <th className="px-4 py-3 text-right font-medium">Suggested PO</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(reorderQuery.data ?? []).map((r) => (
                  <tr key={r.product_id}>
                    <td className="px-4 py-3 font-medium text-ink">{r.product_name}</td>
                    <td className="px-4 py-3 text-muted">{r.sku || '—'}</td>
                    <td className="px-4 py-3 text-right">{r.on_hand}</td>
                    <td className="px-4 py-3 text-right text-muted">{r.min_stock_level}</td>
                    <td className="px-4 py-3 text-right font-semibold text-blue-600">{r.suggested_qty}</td>
                    <td className="px-4 py-3">
                      <Badge variant={r.status === 'out_of_stock' ? 'danger' : 'warning'}>
                        {r.status.replace('_', ' ')}
                      </Badge>
                    </td>
                  </tr>
                ))}
                {(reorderQuery.data ?? []).length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No low-stock reorder suggestions right now.</td></tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'prices' && (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">GRN / PO</th>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Supplier</th>
                  <th className="px-4 py-3 text-right font-medium">Qty</th>
                  <th className="px-4 py-3 text-right font-medium">Unit Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(pricesQuery.data?.data ?? []).map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 text-muted">{new Date(p.received_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{p.receipt_no}</td>
                    <td className="px-4 py-3 font-medium text-ink">{p.product_name}</td>
                    <td className="px-4 py-3 text-muted">{p.supplier_name || '—'}</td>
                    <td className="px-4 py-3 text-right">{Number(p.received_qty)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-ink">{currency} {Number(p.unit_cost).toFixed(2)}</td>
                  </tr>
                ))}
                {(pricesQuery.data?.data ?? []).length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No purchase receipts recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'exchanges' && (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Exchange #</th>
                  <th className="px-4 py-3 font-medium">Original Invoice</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 text-right font-medium">Returned</th>
                  <th className="px-4 py-3 text-right font-medium">Replacement</th>
                  <th className="px-4 py-3 text-right font-medium">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(exchangesQuery.data?.data ?? []).map((x) => (
                  <tr key={x.id}>
                    <td className="px-4 py-3 font-mono text-xs text-ink">{x.exchange_no}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{x.original_invoice_no}</td>
                    <td className="px-4 py-3 capitalize">{x.exchange_type}</td>
                    <td className="px-4 py-3 text-right">{currency} {Number(x.returned_amount).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right">{currency} {Number(x.replacement_amount).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-semibold">{currency} {Number(x.price_difference).toFixed(2)}</td>
                  </tr>
                ))}
                {(exchangesQuery.data?.data ?? []).length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No exchanges recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'loyalty' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="min-w-[220px] rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            {loyaltyQuery.data && (
              <Badge variant="success">Points Balance: {loyaltyQuery.data.points_balance}</Badge>
            )}
          </div>

          {customerId && (
            <form
              className="flex flex-wrap gap-2 max-w-lg"
              onSubmit={(e) => {
                e.preventDefault()
                if (loyaltyPoints) loyaltyMut.mutate()
              }}
            >
              <select
                value={loyaltyType}
                onChange={(e) => setLoyaltyType(e.target.value as 'earn' | 'redeem')}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
              >
                <option value="earn">Earn Points</option>
                <option value="redeem">Redeem Points</option>
              </select>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="Points"
                value={loyaltyPoints}
                onChange={(e) => setLoyaltyPoints(e.target.value)}
                className="w-32"
              />
              <Button type="submit" loading={loyaltyMut.isPending}>Post</Button>
            </form>
          )}

          {loyaltyQuery.data && (
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                    <tr>
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">Description</th>
                      <th className="px-4 py-3 text-right font-medium">Points</th>
                      <th className="px-4 py-3 text-right font-medium">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {loyaltyQuery.data.entries.map((e) => (
                      <tr key={e.id}>
                        <td className="px-4 py-3 text-muted">{new Date(e.created_at).toLocaleDateString()}</td>
                        <td className="px-4 py-3 capitalize">{e.entry_type}</td>
                        <td className="px-4 py-3 text-muted">{e.description}</td>
                        <td className="px-4 py-3 text-right">{e.points}</td>
                        <td className="px-4 py-3 text-right font-semibold">{e.running_points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
