import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpDown, Boxes, PackagePlus, Warehouse } from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from '@/components/ui'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getData } from '@/lib/api/client'
import { coreOpsApi } from '../api'

interface SimpleOption {
  id: number
  name: string
}

export default function GeneralStockPage() {
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [adjOpen, setAdjOpen] = useState(false)
  const [grnOpen, setGrnOpen] = useState(false)

  const [adjForm, setAdjForm] = useState({
    product_id: '',
    warehouse_id: '',
    adjustment_type: 'increase' as 'increase' | 'decrease' | 'correction' | 'damaged' | 'expired' | 'opening',
    quantity_delta: '',
    unit_cost: '0',
    reason: '',
  })

  const [grnForm, setGrnForm] = useState({
    supplier_id: '',
    warehouse_id: '',
    product_id: '',
    quantity: '',
    unit_cost: '',
  })

  const warehousesQuery = useQuery({
    queryKey: ['core-ops', 'warehouses'],
    queryFn: coreOpsApi.warehouses,
  })

  const stockQuery = useQuery({
    queryKey: ['core-ops', 'stock', page],
    queryFn: () => coreOpsApi.stockOverview(page),
  })

  const productsQuery = useQuery({
    queryKey: ['core-ops', 'products-options'],
    queryFn: () => getData<{ data?: SimpleOption[] } | SimpleOption[]>('/products', { per_page: 200 }),
  })

  const suppliersQuery = useQuery({
    queryKey: ['core-ops', 'suppliers-options'],
    queryFn: () => getData<{ data?: SimpleOption[] } | SimpleOption[]>('/inventory/suppliers', { per_page: 200 }),
  })

  const products: SimpleOption[] = Array.isArray(productsQuery.data)
    ? productsQuery.data
    : (productsQuery.data?.data ?? [])
  const suppliers: SimpleOption[] = Array.isArray(suppliersQuery.data)
    ? suppliersQuery.data
    : (suppliersQuery.data?.data ?? [])

  const adjustMut = useMutation({
    mutationFn: () =>
      coreOpsApi.adjustStock({
        product_id: Number(adjForm.product_id),
        warehouse_id: adjForm.warehouse_id ? Number(adjForm.warehouse_id) : undefined,
        adjustment_type: adjForm.adjustment_type,
        quantity_delta: Number(adjForm.quantity_delta),
        unit_cost: Number(adjForm.unit_cost || 0),
        reason: adjForm.reason.trim(),
      }),
    onSuccess: (res) => {
      toast.success(`Stock adjusted. New balance: ${res.balance_after}`)
      setAdjOpen(false)
      setAdjForm({ product_id: '', warehouse_id: '', adjustment_type: 'increase', quantity_delta: '', unit_cost: '0', reason: '' })
      qc.invalidateQueries({ queryKey: ['core-ops', 'stock'] })
    },
    onError: (err: Error) => toast.error(err.message || 'Could not adjust stock'),
  })

  const receiveMut = useMutation({
    mutationFn: () =>
      coreOpsApi.receivePurchase({
        supplier_id: Number(grnForm.supplier_id),
        warehouse_id: grnForm.warehouse_id ? Number(grnForm.warehouse_id) : undefined,
        items: [
          {
            product_id: Number(grnForm.product_id),
            quantity: Number(grnForm.quantity),
            unit_cost: Number(grnForm.unit_cost),
          },
        ],
      }),
    onSuccess: (res) => {
      toast.success(`Goods received (${res.document_no}). Total: NPR ${res.total_amount.toFixed(2)}`)
      setGrnOpen(false)
      setGrnForm({ supplier_id: '', warehouse_id: '', product_id: '', quantity: '', unit_cost: '' })
      qc.invalidateQueries({ queryKey: ['core-ops', 'stock'] })
    },
    onError: (err: Error) => toast.error(err.message || 'Could not receive goods'),
  })

  const rows = stockQuery.data?.data ?? []
  const warehouses = warehousesQuery.data ?? []

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Warehouses & Stock Control"
        description="Manage branch warehouse stock, adjustments, and goods receiving into inventory."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setAdjOpen(true)}>
              <ArrowUpDown className="h-4 w-4" /> Adjust Stock
            </Button>
            <Button size="sm" onClick={() => setGrnOpen(true)}>
              <PackagePlus className="h-4 w-4" /> Receive Goods
            </Button>
          </div>
        }
      />

      {warehouses.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {warehouses.map((w) => (
            <Card key={w.id}>
              <CardContent className="flex items-center gap-3 p-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-soft text-forest">
                  <Warehouse className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{w.name}</p>
                  <p className="text-xs text-muted">{w.code ?? `WH-${w.id}`}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      <Card>
        <CardContent className="p-0">
          {stockQuery.isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : stockQuery.isError ? (
            <div className="p-6">
              <ErrorState
                title="Could not load stock overview"
                description="Unable to fetch warehouse stock balances."
                onRetry={() => stockQuery.refetch()}
              />
            </div>
          ) : rows.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Boxes className="h-6 w-6" />}
                title="No warehouse stock records yet"
                description="Post an opening adjustment or receive goods from a supplier to start tracking stock."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Product</th>
                    <th className="px-4 py-3 font-medium">SKU / Barcode</th>
                    <th className="px-4 py-3 font-medium">Warehouse</th>
                    <th className="px-4 py-3 text-right font-medium">On Hand</th>
                    <th className="px-4 py-3 text-right font-medium">Reserved</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((row) => {
                    const onHand = Number(row.quantity_on_hand)
                    const reserved = Number(row.quantity_reserved || 0)
                    const minStock = Number(row.min_stock || 0)
                    const status = onHand <= 0 ? 'out' : minStock > 0 && onHand <= minStock ? 'low' : 'ok'
                    return (
                      <tr key={row.id} className="hover:bg-canvas/40">
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink">{row.product_name}</p>
                          {row.variant_name ? <p className="text-xs text-muted">{row.variant_name}</p> : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted">
                          <div>{row.product_sku || '—'}</div>
                          <div>{row.product_barcode || ''}</div>
                        </td>
                        <td className="px-4 py-3 text-muted">{row.warehouse_name}</td>
                        <td className="px-4 py-3 text-right font-semibold text-ink">{onHand.toFixed(2)}</td>
                        <td className="px-4 py-3 text-right text-muted">{reserved.toFixed(2)}</td>
                        <td className="px-4 py-3">
                          <Badge variant={status === 'out' ? 'danger' : status === 'low' ? 'warning' : 'success'}>
                            {status === 'out' ? 'Out of Stock' : status === 'low' ? 'Low Stock' : 'In Stock'}
                          </Badge>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {stockQuery.data && stockQuery.data.last_page > 1 ? (
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-xs text-muted">
            Page {stockQuery.data.current_page} of {stockQuery.data.last_page}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= stockQuery.data.last_page}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}

      <Dialog open={adjOpen} onOpenChange={setAdjOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Stock Adjustment</DialogTitle>
          </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            adjustMut.mutate()
          }}
        >
          <div className="space-y-1">
            <label className="text-xs font-medium text-ink">Product *</label>
            <select
              required
              value={adjForm.product_id}
              onChange={(e) => setAdjForm((f) => ({ ...f, product_id: e.target.value }))}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Select product...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink">Type *</label>
              <select
                value={adjForm.adjustment_type}
                onChange={(e) =>
                  setAdjForm((f) => ({
                    ...f,
                    adjustment_type: e.target.value as typeof adjForm.adjustment_type,
                  }))
                }
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
              >
                <option value="increase">Increase</option>
                <option value="decrease">Decrease</option>
                <option value="correction">Correction</option>
                <option value="damaged">Damaged</option>
                <option value="expired">Expired</option>
                <option value="opening">Opening Balance</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink">Qty Delta (+ / -) *</label>
              <Input
                type="number"
                step="0.01"
                required
                placeholder="e.g. 10 or -2"
                value={adjForm.quantity_delta}
                onChange={(e) => setAdjForm((f) => ({ ...f, quantity_delta: e.target.value }))}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-ink">Unit Cost (NPR)</label>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={adjForm.unit_cost}
              onChange={(e) => setAdjForm((f) => ({ ...f, unit_cost: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-ink">Reason *</label>
            <Input
              required
              placeholder="Explain why stock is being adjusted"
              value={adjForm.reason}
              onChange={(e) => setAdjForm((f) => ({ ...f, reason: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAdjOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={adjustMut.isPending}>
              Post Adjustment
            </Button>
          </div>
        </form>
        </DialogContent>
      </Dialog>

      <Dialog open={grnOpen} onOpenChange={setGrnOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Receive Goods (GRN)</DialogTitle>
          </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            receiveMut.mutate()
          }}
        >
          <div className="space-y-1">
            <label className="text-xs font-medium text-ink">Supplier *</label>
            <select
              required
              value={grnForm.supplier_id}
              onChange={(e) => setGrnForm((f) => ({ ...f, supplier_id: e.target.value }))}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Select supplier...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-ink">Product *</label>
            <select
              required
              value={grnForm.product_id}
              onChange={(e) => setGrnForm((f) => ({ ...f, product_id: e.target.value }))}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Select product...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink">Quantity *</label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={grnForm.quantity}
                onChange={(e) => setGrnForm((f) => ({ ...f, quantity: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink">Unit Cost (NPR) *</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                required
                value={grnForm.unit_cost}
                onChange={(e) => setGrnForm((f) => ({ ...f, unit_cost: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setGrnOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={receiveMut.isPending}>
              Confirm Receipt
            </Button>
          </div>
        </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
