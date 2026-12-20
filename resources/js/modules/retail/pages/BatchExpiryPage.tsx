import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Plus, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Button, Card, CardContent, EmptyState, Input, PageHeader } from '@/components/ui'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getData, patchData, postData } from '@/lib/api/client'
import { useAuthStore } from '@/stores/auth-store'

interface BatchRow {
  id: number
  product_name: string
  product_sku: string | null
  supplier_name: string | null
  batch_number: string
  manufactured_date: string | null
  expiry_date: string
  available_qty: number | string
  unit_cost: number | string
  status: string
}

interface SimpleOption {
  id: number
  name: string
}

export default function BatchExpiryPage() {
  const qc = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const [windowFilter, setWindowFilter] = useState<string>('')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    product_id: '',
    supplier_id: '',
    batch_number: '',
    manufactured_date: '',
    expiry_date: '',
    received_qty: '',
    unit_cost: '0',
  })

  const batchesQuery = useQuery({
    queryKey: ['retail', 'batches', windowFilter],
    queryFn: () =>
      getData<{ data: BatchRow[] }>('/retail/batches', windowFilter ? { expiry_window: windowFilter } : undefined),
  })

  const productsQuery = useQuery({
    queryKey: ['retail', 'batch-products'],
    queryFn: () => getData<{ data?: SimpleOption[] } | SimpleOption[]>('/products', { per_page: 200 }),
  })
  const suppliersQuery = useQuery({
    queryKey: ['retail', 'batch-suppliers'],
    queryFn: () => getData<{ data?: SimpleOption[] } | SimpleOption[]>('/inventory/suppliers', { per_page: 200 }),
  })

  const products: SimpleOption[] = Array.isArray(productsQuery.data)
    ? productsQuery.data
    : (productsQuery.data?.data ?? [])
  const suppliers: SimpleOption[] = Array.isArray(suppliersQuery.data)
    ? suppliersQuery.data
    : (suppliersQuery.data?.data ?? [])

  const createMut = useMutation({
    mutationFn: () =>
      postData('/retail/batches', {
        product_id: Number(form.product_id),
        supplier_id: form.supplier_id ? Number(form.supplier_id) : undefined,
        batch_number: form.batch_number.trim(),
        manufactured_date: form.manufactured_date || undefined,
        expiry_date: form.expiry_date,
        received_qty: Number(form.received_qty),
        unit_cost: Number(form.unit_cost || 0),
      }),
    onSuccess: () => {
      toast.success('Batch registered.')
      setOpen(false)
      setForm({ product_id: '', supplier_id: '', batch_number: '', manufactured_date: '', expiry_date: '', received_qty: '', unit_cost: '0' })
      qc.invalidateQueries({ queryKey: ['retail', 'batches'] })
    },
    onError: (e: Error) => toast.error(e.message || 'Could not register batch'),
  })

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      patchData(`/retail/batches/${id}/status`, { status }),
    onSuccess: () => {
      toast.success('Batch status updated.')
      qc.invalidateQueries({ queryKey: ['retail', 'batches'] })
    },
    onError: (e: Error) => toast.error(e.message || 'Could not update batch'),
  })

  const rows = batchesQuery.data?.data ?? []
  const tabs = [
    { key: '', label: 'All (FEFO)' },
    { key: '7', label: '≤ 7 Days' },
    { key: '30', label: '≤ 30 Days' },
    { key: '90', label: '≤ 90 Days' },
    { key: 'expired', label: 'Expired' },
    { key: 'quarantined', label: 'Quarantined' },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Batch & Expiry Centre"
        description="Track distinct product batches in FEFO (First Expiry, First Out) order. Expired or quarantined batches are blocked from normal sales."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Register Batch
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key || 'all'}
            type="button"
            onClick={() => setWindowFilter(t.key)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              windowFilter === t.key
                ? 'border-forest bg-forest text-white'
                : 'border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {rows.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<AlertTriangle className="h-6 w-6" />}
                title="No batches in this view"
                description="Register batches during receiving to monitor expiry dates and quarantine unsafe stock."
              />
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Batch #</th>
                  <th className="px-4 py-3 font-medium">Supplier</th>
                  <th className="px-4 py-3 font-medium">Expiry</th>
                  <th className="px-4 py-3 text-right font-medium">Available</th>
                  <th className="px-4 py-3 text-right font-medium">Unit Cost</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-canvas/40">
                    <td className="px-4 py-3 font-medium text-ink">{r.product_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{r.batch_number}</td>
                    <td className="px-4 py-3 text-muted">{r.supplier_name || '—'}</td>
                    <td className="px-4 py-3 font-medium text-ink">{r.expiry_date}</td>
                    <td className="px-4 py-3 text-right">{Number(r.available_qty).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right text-muted">
                      {currency} {Number(r.unit_cost).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          r.status === 'expired' || r.status === 'written_off'
                            ? 'danger'
                            : r.status === 'near_expiry' || r.status === 'quarantined'
                              ? 'warning'
                              : 'success'
                        }
                      >
                        {r.status.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {r.status !== 'quarantined' && r.status !== 'written_off' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => statusMut.mutate({ id: r.id, status: 'quarantined' })}
                        >
                          <ShieldAlert className="h-3.5 w-3.5" /> Quarantine
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Register New Batch</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              createMut.mutate()
            }}
          >
            <select
              required
              value={form.product_id}
              onChange={(e) => setForm((f) => ({ ...f, product_id: e.target.value }))}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Select product *</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <select
              value={form.supplier_id}
              onChange={(e) => setForm((f) => ({ ...f, supplier_id: e.target.value }))}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Select supplier (optional)</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <Input
              required
              placeholder="Batch number * (e.g. B2026-01)"
              value={form.batch_number}
              onChange={(e) => setForm((f) => ({ ...f, batch_number: e.target.value }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-muted">Mfg Date</label>
                <Input
                  type="date"
                  value={form.manufactured_date}
                  onChange={(e) => setForm((f) => ({ ...f, manufactured_date: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted">Expiry Date *</label>
                <Input
                  type="date"
                  required
                  value={form.expiry_date}
                  onChange={(e) => setForm((f) => ({ ...f, expiry_date: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="Received Qty *"
                value={form.received_qty}
                onChange={(e) => setForm((f) => ({ ...f, received_qty: e.target.value }))}
              />
              <Input
                type="number"
                step="0.01"
                min="0"
                placeholder={`Unit Cost (${currency})`}
                value={form.unit_cost}
                onChange={(e) => setForm((f) => ({ ...f, unit_cost: e.target.value }))}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" loading={createMut.isPending}>Save Batch</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
