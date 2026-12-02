import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Flame, Plus } from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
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
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { PERMISSIONS } from '@/lib/permissions'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import { inventoryApi } from '../api'
import type { WastageRecordItem } from '../types'

export default function WastagePage() {
  const queryClient = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.INVENTORY_MANAGE))

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(false)
  const [ingredientId, setIngredientId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState('')

  const query = useQuery({
    queryKey: ['inventory', 'wastage', { search, page }],
    queryFn: () => inventoryApi.listWastage({ search: search || undefined, page, per_page: 20 }),
  })

  const ingredientsQuery = useQuery({
    queryKey: ['inventory', 'ingredients', 'options'],
    queryFn: () => inventoryApi.listIngredients({ per_page: 100 }),
  })

  const recordMutation = useMutation({
    mutationFn: () =>
      inventoryApi.recordWastage({
        ingredient_id: Number(ingredientId),
        quantity: Number(quantity),
        reason: reason.trim(),
      }),
    onSuccess: () => {
      toast.success('Wastage recorded and stock deducted')
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      setOpen(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const openModal = () => {
    const first = ingredientsQuery.data?.data?.[0]
    setIngredientId(first ? String(first.id) : '')
    setQuantity('')
    setReason('')
    setOpen(true)
  }

  const columns: Column<WastageRecordItem>[] = [
    {
      key: 'ingredient',
      header: 'Ingredient',
      cell: (row) => (
        <div>
          <p className="font-medium text-ink">{row.ingredient?.name ?? 'Ingredient'}</p>
          <p className="text-xs text-muted">{row.branch?.name ?? 'Active branch'}</p>
        </div>
      ),
    },
    {
      key: 'quantity',
      header: 'Wasted qty',
      cell: (row) => (
        <span className="font-mono text-sm font-semibold text-[#B03A2E]">
          -{Number(row.quantity).toFixed(3)} {row.ingredient?.unit ?? ''}
        </span>
      ),
    },
    {
      key: 'cost',
      header: 'Estimated loss',
      cell: (row) => (
        <span className="font-mono text-sm">{formatCurrency(row.cost, currency)}</span>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      cell: (row) => <span className="text-sm text-ink">{row.reason}</span>,
    },
    {
      key: 'created_at',
      header: 'Recorded',
      hideBelow: 'md',
      cell: (row) => <span className="text-xs text-muted">{formatDateTime(row.created_at)}</span>,
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Wastage records"
        description="Log spoilage, kitchen spills, and expired stock with automatic cost and ledger tracking."
        actions={
          canManage ? (
            <Button onClick={openModal}>
              <Plus className="h-4 w-4" /> Record wastage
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
            placeholder="Search ingredient or reason..."
            className="w-72"
          />
        </CardHeader>
        <CardContent className="p-0">
          {query.isError ? (
            <ErrorState
              title="Could not load wastage records"
              description={normalizeApiError(query.error).message}
              onRetry={() => query.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={query.data?.data ?? []}
              loading={query.isLoading}
              rowKey={(row) => row.id}
              emptyIcon={<Flame />}
              emptyTitle="No wastage recorded"
              emptyDescription="Spoiled or damaged stock logs will appear here."
            />
          )}
        </CardContent>
        {query.data?.meta ? <Pagination page={page} meta={query.data.meta} onPageChange={setPage} /> : null}
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record stock wastage</DialogTitle>
            <DialogDescription>Deducts wasted stock and posts a wastage entry to the ledger.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              recordMutation.mutate()
            }}
          >
            <FormField label="Ingredient" required>
              <Select value={ingredientId} onChange={(e) => setIngredientId(e.target.value)} required>
                {(ingredientsQuery.data?.data ?? []).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.unit})
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Quantity wasted" required>
              <Input
                type="number"
                step="0.001"
                min="0.001"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Reason" required>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Spoiled in walk-in chiller"
                required
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={recordMutation.isPending}>
                Save wastage
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
