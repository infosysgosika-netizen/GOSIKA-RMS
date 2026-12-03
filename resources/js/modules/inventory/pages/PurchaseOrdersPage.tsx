import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardCheck, PackagePlus, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  ConfirmDialog,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  Textarea,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { PERMISSIONS } from '@/lib/permissions'
import { formatCurrency, formatDate } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import { inventoryApi } from '../api'
import type { PurchaseOrderRecord } from '../types'

interface PoLineDraft {
  ingredient_id: string
  quantity: string
  unit_cost: string
}

export default function PurchaseOrdersPage() {
  const queryClient = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.PURCHASE_ORDER_MANAGE))

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)
  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrderRecord | null>(null)

  const [supplierId, setSupplierId] = useState('')
  const [expectedAt, setExpectedAt] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<PoLineDraft[]>([])

  const poQuery = useQuery({
    queryKey: ['inventory', 'purchase-orders', { search, status, page }],
    queryFn: () =>
      inventoryApi.listPurchaseOrders({
        search: search || undefined,
        status: status === 'all' ? undefined : status,
        page,
        per_page: 15,
      }),
  })

  const suppliersQuery = useQuery({
    queryKey: ['inventory', 'suppliers', 'options'],
    queryFn: () => inventoryApi.listSuppliers({ per_page: 100 }),
  })

  const ingredientsQuery = useQuery({
    queryKey: ['inventory', 'ingredients', 'options'],
    queryFn: () => inventoryApi.listIngredients({ per_page: 100 }),
  })

  const ingredients = ingredientsQuery.data?.data ?? []

  const openCreate = () => {
    const firstSupplier = suppliersQuery.data?.data?.[0]
    const firstIngredient = ingredients[0]
    setSupplierId(firstSupplier ? String(firstSupplier.id) : '')
    setExpectedAt('')
    setNotes('')
    setLines(
      firstIngredient
        ? [
            {
              ingredient_id: String(firstIngredient.id),
              quantity: '10',
              unit_cost: String(firstIngredient.cost_per_unit),
            },
          ]
        : [],
    )
    setCreateOpen(true)
  }

  const createMutation = useMutation({
    mutationFn: () =>
      inventoryApi.createPurchaseOrder({
        supplier_id: Number(supplierId),
        expected_at: expectedAt || undefined,
        notes: notes.trim() || undefined,
        items: lines.map((line) => ({
          ingredient_id: Number(line.ingredient_id),
          quantity: Number(line.quantity) || 0,
          unit_cost: Number(line.unit_cost) || 0,
        })),
      }),
    onSuccess: () => {
      toast.success('Purchase order created')
      queryClient.invalidateQueries({ queryKey: ['inventory', 'purchase-orders'] })
      setCreateOpen(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const receiveMutation = useMutation({
    mutationFn: (id: number) => inventoryApi.receivePurchaseOrder(id),
    onSuccess: () => {
      toast.success('Stock received into branch inventory')
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      setReceiveTarget(null)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const columns: Column<PurchaseOrderRecord>[] = [
    {
      key: 'number',
      header: 'PO #',
      cell: (row) => (
        <div>
          <p className="font-mono font-semibold text-ink">{row.number}</p>
          <p className="text-xs text-muted">{row.supplier?.name ?? 'Supplier'}</p>
        </div>
      ),
    },
    {
      key: 'items',
      header: 'Items',
      hideBelow: 'md',
      cell: (row) => <span className="text-sm text-muted">{row.items.length} line(s)</span>,
    },
    {
      key: 'total',
      header: 'Total',
      cell: (row) => (
        <span className="font-mono font-semibold tabular-nums">
          {formatCurrency(row.total, currency)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'ordered_at',
      header: 'Ordered',
      hideBelow: 'lg',
      cell: (row) => <span className="text-xs text-muted">{formatDate(row.ordered_at ?? row.received_at ?? '')}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        canManage && row.status !== 'received' && row.status !== 'cancelled' ? (
          <Button variant="secondary" size="sm" onClick={() => setReceiveTarget(row)}>
            <ClipboardCheck className="h-3.5 w-3.5" /> Receive stock
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Purchase orders"
        description="Create supplier purchase orders and receive stock directly into branch inventory."
        actions={
          canManage ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> New purchase order
            </Button>
          ) : null
        }
      />

      <Card>
        <CardHeader>
          <SearchInput
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
            placeholder="Search PO number or supplier..."
            className="w-72"
          />
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(1)
            }}
            className="w-40"
          >
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="ordered">Ordered</option>
            <option value="received">Received</option>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          {poQuery.isError ? (
            <ErrorState
              title="Could not load purchase orders"
              description={normalizeApiError(poQuery.error).message}
              onRetry={() => poQuery.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={poQuery.data?.data ?? []}
              loading={poQuery.isLoading}
              rowKey={(row) => row.id}
              emptyIcon={<PackagePlus />}
              emptyTitle="No purchase orders"
              emptyDescription="Issue a purchase order to replenish ingredients from a supplier."
            />
          )}
        </CardContent>
        {poQuery.data?.meta ? <Pagination page={page} meta={poQuery.data.meta} onPageChange={setPage} /> : null}
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>New purchase order</DialogTitle>
            <DialogDescription>Add supplier and ingredient quantities to order.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              createMutation.mutate()
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Supplier" required>
                <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
                  {(suppliersQuery.data?.data ?? []).map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Expected delivery">
                <Input type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
              </FormField>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-ink">Order lines</span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const ing = ingredients[0]
                    if (!ing) return
                    setLines([
                      ...lines,
                      { ingredient_id: String(ing.id), quantity: '5', unit_cost: String(ing.cost_per_unit) },
                    ])
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add item
                </Button>
              </div>
              {lines.map((line, index) => (
                <div key={index} className="grid grid-cols-[1fr_100px_110px_36px] items-center gap-2">
                  <Select
                    value={line.ingredient_id}
                    onChange={(e) => {
                      const ing = ingredients.find((i) => String(i.id) === e.target.value)
                      const next = [...lines]
                      next[index] = {
                        ...line,
                        ingredient_id: e.target.value,
                        unit_cost: ing ? String(ing.cost_per_unit) : line.unit_cost,
                      }
                      setLines(next)
                    }}
                  >
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name} ({ing.unit})
                      </option>
                    ))}
                  </Select>
                  <Input
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...lines]
                      next[index] = { ...line, quantity: e.target.value }
                      setLines(next)
                    }}
                    placeholder="Qty"
                    required
                  />
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={line.unit_cost}
                    onChange={(e) => {
                      const next = [...lines]
                      next[index] = { ...line, unit_cost: e.target.value }
                      setLines(next)
                    }}
                    placeholder="Unit cost"
                    required
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setLines(lines.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-danger" />
                  </Button>
                </div>
              ))}
            </div>

            <FormField label="Notes">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
            </FormField>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={createMutation.isPending}>
                Create PO
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(receiveTarget)}
        onOpenChange={(open) => !open && setReceiveTarget(null)}
        title={`Receive ${receiveTarget?.number ?? 'PO'}?`}
        description="This will transactionally increase branch stock balances and recalculate weighted average costs."
        confirmLabel="Receive stock"
        loading={receiveMutation.isPending}
        onConfirm={() => receiveTarget && receiveMutation.mutate(receiveTarget.id)}
      />
    </div>
  )
}
