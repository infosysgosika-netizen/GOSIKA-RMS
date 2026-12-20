import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Calculator, FileText, Plus, Truck } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Button, Card, CardContent, Input, PageHeader } from '@/components/ui'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getData, patchData, postData } from '@/lib/api/client'
import { useAuthStore } from '@/stores/auth-store'

interface TradeOrderRow {
  id: number
  order_no: string
  order_kind: string
  customer_name: string | null
  total_amount: number | string
  advance_amount: number | string
  production_stage: string | null
  status: string
  expected_date: string | null
}

interface DeliveryRow {
  id: number
  delivery_no: string
  order_no: string
  vehicle_number: string | null
  driver_name: string | null
  site_address: string | null
  dispatch_date: string | null
  status: string
}

interface SimpleOption {
  id: number
  name: string
}

export default function TradeOrdersPage() {
  const qc = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const [tab, setTab] = useState<'orders' | 'deliveries' | 'calculator'>('orders')
  const [orderOpen, setOrderOpen] = useState(false)
  const [form, setForm] = useState({ order_kind: 'sales_order', customer_id: '', total_amount: '', advance_amount: '0', expected_date: '', delivery_address: '', notes: '' })

  // Hardware measurement calculator state
  const [calcMode, setCalcMode] = useState<'area' | 'volume'>('area')
  const [length, setLength] = useState('4')
  const [width, setWidth] = useState('3')
  const [height, setHeight] = useState('1')
  const [rate, setRate] = useState('250')

  const ordersQuery = useQuery({
    queryKey: ['trade', 'orders'],
    queryFn: () => getData<{ data: TradeOrderRow[] }>('/trade/orders'),
    enabled: tab === 'orders',
  })
  const deliveriesQuery = useQuery({
    queryKey: ['trade', 'deliveries'],
    queryFn: () => getData<{ data: DeliveryRow[] }>('/trade/deliveries'),
    enabled: tab === 'deliveries',
  })
  const customersQuery = useQuery({
    queryKey: ['trade', 'order-customers'],
    queryFn: () => getData<{ data?: SimpleOption[] } | SimpleOption[]>('/customers', { per_page: 200 }),
  })
  const customers: SimpleOption[] = Array.isArray(customersQuery.data) ? customersQuery.data : (customersQuery.data?.data ?? [])

  const createOrder = useMutation({
    mutationFn: () =>
      postData('/trade/orders', {
        order_kind: form.order_kind,
        customer_id: form.customer_id ? Number(form.customer_id) : undefined,
        total_amount: Number(form.total_amount),
        advance_amount: Number(form.advance_amount || 0),
        expected_date: form.expected_date || undefined,
        delivery_address: form.delivery_address.trim() || undefined,
        notes: form.notes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Order saved.')
      setOrderOpen(false)
      setForm({ order_kind: 'sales_order', customer_id: '', total_amount: '', advance_amount: '0', expected_date: '', delivery_address: '', notes: '' })
      qc.invalidateQueries({ queryKey: ['trade', 'orders'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const convertQtn = useMutation({
    mutationFn: (id: number) => postData(`/trade/orders/${id}/convert`, {}),
    onSuccess: () => {
      toast.success('Converted quotation to Sales Order.')
      qc.invalidateQueries({ queryKey: ['trade', 'orders'] })
    },
  })

  const updateStage = useMutation({
    mutationFn: ({ id, production_stage }: { id: number; production_stage: string }) =>
      patchData(`/trade/orders/${id}/stage`, { production_stage }),
    onSuccess: () => {
      toast.success('Production stage updated.')
      qc.invalidateQueries({ queryKey: ['trade', 'orders'] })
    },
  })

  const qty = calcMode === 'area'
    ? Number(length || 0) * Number(width || 0)
    : Number(length || 0) * Number(width || 0) * Number(height || 0)
  const calcTotal = qty * Number(rate || 0)

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Orders, Quotations & Deliveries"
        description="Wholesale sales orders, furniture quotations/custom production tracking, material deliveries, and measurement calculator."
        actions={
          <Button size="sm" onClick={() => setOrderOpen(true)}><Plus className="h-4 w-4" /> New Order / Quote</Button>
        }
      />

      <div className="inline-flex flex-wrap rounded-lg border border-line bg-surface p-1 gap-1">
        <button type="button" onClick={() => setTab('orders')} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${tab === 'orders' ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}>
          <FileText className="h-4 w-4" /> Quotations & Orders
        </button>
        <button type="button" onClick={() => setTab('deliveries')} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${tab === 'deliveries' ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}>
          <Truck className="h-4 w-4" /> Deliveries
        </button>
        <button type="button" onClick={() => setTab('calculator')} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${tab === 'calculator' ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}>
          <Calculator className="h-4 w-4" /> Measurement Calculator
        </button>
      </div>

      {tab === 'orders' && (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Order #</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-4 py-3 text-right font-medium">Advance</th>
                  <th className="px-4 py-3 font-medium">Stage / Status</th>
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(ordersQuery.data?.data ?? []).map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-mono text-xs text-ink">{o.order_no}</td>
                    <td className="px-4 py-3 capitalize">{o.order_kind.replace('_', ' ')}</td>
                    <td className="px-4 py-3 text-muted">{o.customer_name || 'Walk-in'}</td>
                    <td className="px-4 py-3 text-right font-medium">{currency} {Number(o.total_amount).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-muted">{currency} {Number(o.advance_amount).toFixed(2)}</td>
                    <td className="px-4 py-3">
                      {o.order_kind === 'custom_order' ? (
                        <select
                          value={o.production_stage ?? 'confirmed'}
                          onChange={(e) => updateStage.mutate({ id: o.id, production_stage: e.target.value })}
                          className="rounded border border-line bg-surface px-2 py-1 text-xs"
                        >
                          {['confirmed', 'material_prep', 'cutting', 'assembly', 'finishing', 'qc', 'ready_for_delivery'].map((st) => (
                            <option key={st} value={st}>{st.replace(/_/g, ' ')}</option>
                          ))}
                        </select>
                      ) : (
                        <Badge variant={o.status === 'confirmed' || o.status === 'fulfilled' ? 'success' : 'neutral'}>{o.status}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {o.order_kind === 'quotation' && (
                        <Button size="sm" variant="secondary" onClick={() => convertQtn.mutate(o.id)}>Convert to SO</Button>
                      )}
                    </td>
                  </tr>
                ))}
                {(ordersQuery.data?.data ?? []).length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-muted">No trade orders or quotations yet.</td></tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'deliveries' && (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Delivery #</th>
                  <th className="px-4 py-3 font-medium">Order #</th>
                  <th className="px-4 py-3 font-medium">Vehicle / Driver</th>
                  <th className="px-4 py-3 font-medium">Site Address</th>
                  <th className="px-4 py-3 font-medium">Dispatch</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(deliveriesQuery.data?.data ?? []).map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-mono text-xs text-ink">{d.delivery_no}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{d.order_no}</td>
                    <td className="px-4 py-3 text-muted">{d.vehicle_number || '—'} {d.driver_name ? `· ${d.driver_name}` : ''}</td>
                    <td className="px-4 py-3 text-muted">{d.site_address || '—'}</td>
                    <td className="px-4 py-3 text-muted">{d.dispatch_date || '—'}</td>
                    <td className="px-4 py-3"><Badge variant="info">{d.status}</Badge></td>
                  </tr>
                ))}
                {(deliveriesQuery.data?.data ?? []).length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No deliveries dispatched yet.</td></tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'calculator' && (
        <Card className="max-w-lg">
          <CardContent className="p-5 space-y-4">
            <div className="inline-flex rounded-lg border border-line bg-canvas p-1">
              <button type="button" onClick={() => setCalcMode('area')} className={`rounded px-3 py-1 text-xs font-medium ${calcMode === 'area' ? 'bg-forest text-white' : 'text-muted'}`}>Area (L × W)</button>
              <button type="button" onClick={() => setCalcMode('volume')} className={`rounded px-3 py-1 text-xs font-medium ${calcMode === 'volume' ? 'bg-forest text-white' : 'text-muted'}`}>Volume (L × W × H)</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="space-y-1"><label className="text-xs text-muted">Length (ft)</label><Input type="number" step="0.01" value={length} onChange={(e) => setLength(e.target.value)} /></div>
              <div className="space-y-1"><label className="text-xs text-muted">Width (ft)</label><Input type="number" step="0.01" value={width} onChange={(e) => setWidth(e.target.value)} /></div>
              {calcMode === 'volume' && <div className="space-y-1"><label className="text-xs text-muted">Height (ft)</label><Input type="number" step="0.01" value={height} onChange={(e) => setHeight(e.target.value)} /></div>}
            </div>
            <div className="space-y-1"><label className="text-xs text-muted">Rate per {calcMode === 'area' ? 'sq. ft.' : 'cu. ft.'} ({currency})</label><Input type="number" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} /></div>
            <div className="rounded-lg border border-line bg-canvas p-4 flex items-center justify-between">
              <span className="text-sm text-muted">Computed {qty.toFixed(2)} {calcMode === 'area' ? 'sq. ft.' : 'cu. ft.'}</span>
              <span className="text-lg font-bold text-ink">{currency} {calcTotal.toFixed(2)}</span>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={orderOpen} onOpenChange={setOrderOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>New Quotation / Order</DialogTitle></DialogHeader>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createOrder.mutate() }}>
            <select value={form.order_kind} onChange={(e) => setForm((f) => ({ ...f, order_kind: e.target.value }))} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <option value="sales_order">Sales Order (Wholesale / Bulk)</option>
              <option value="quotation">Quotation</option>
              <option value="custom_order">Custom Order (Furniture / Production)</option>
            </select>
            <select value={form.customer_id} onChange={(e) => setForm((f) => ({ ...f, customer_id: e.target.value }))} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <option value="">Customer (optional)</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <Input type="number" step="0.01" min="0" required placeholder={`Total (${currency}) *`} value={form.total_amount} onChange={(e) => setForm((f) => ({ ...f, total_amount: e.target.value }))} />
              <Input type="number" step="0.01" min="0" placeholder={`Advance (${currency})`} value={form.advance_amount} onChange={(e) => setForm((f) => ({ ...f, advance_amount: e.target.value }))} />
            </div>
            <Input type="date" value={form.expected_date} onChange={(e) => setForm((f) => ({ ...f, expected_date: e.target.value }))} />
            <Input placeholder="Delivery address" value={form.delivery_address} onChange={(e) => setForm((f) => ({ ...f, delivery_address: e.target.value }))} />
            <Input placeholder="Notes / dimensions / specs" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setOrderOpen(false)}>Cancel</Button>
              <Button type="submit" loading={createOrder.isPending}>Save</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
