import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeftRight, Boxes, Pencil, Plus, SlidersHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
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
  StatCard,
  Switch,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { PERMISSIONS } from '@/lib/permissions'
import { formatCurrency } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import { getIndustryFormPreset } from '@/config/industry-workspaces'
import type { Ingredient } from '@/types'
import { inventoryApi } from '../api'

export default function InventoryPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const activeBranchId = useAuthStore((s) => s.activeBranchId)
  const currency = user?.tenant?.currency ?? 'NPR'
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.INVENTORY_MANAGE))
  const businessType = (user?.tenant as { business_type?: string } | null | undefined)?.business_type
  const isRestaurant = businessType === 'restaurant'
  const preset = getIndustryFormPreset(businessType)
  const itemLabel = preset.stockItemLabel
  const itemTitle = preset.stockItemTitle

  const [search, setSearch] = useState('')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [page, setPage] = useState(1)

  const [editTarget, setEditTarget] = useState<Ingredient | null>(null)
  const [ingredientDialogOpen, setIngredientDialogOpen] = useState(false)
  const [adjustTarget, setAdjustTarget] = useState<Ingredient | null>(null)
  const [transferTarget, setTransferTarget] = useState<Ingredient | null>(null)

  // Ingredient form state
  const [name, setName] = useState('')
  const [sku, setSku] = useState('')
  const [unit, setUnit] = useState('kg')
  const [reorderLevel, setReorderLevel] = useState('3')
  const [costPerUnit, setCostPerUnit] = useState('0')

  // Adjustment state
  const [adjustQty, setAdjustQty] = useState('')
  const [adjustNotes, setAdjustNotes] = useState('')

  // Transfer state
  const [toBranchId, setToBranchId] = useState('')
  const [transferQty, setTransferQty] = useState('')
  const [transferNotes, setTransferNotes] = useState('')

  const ingredientsQuery = useQuery({
    queryKey: ['inventory', 'ingredients', { search, lowStockOnly, page, activeBranchId }],
    queryFn: () =>
      inventoryApi.listIngredients({
        search: search || undefined,
        low_stock: lowStockOnly ? 1 : undefined,
        page,
        per_page: 20,
      }),
  })

  const unitsQuery = useQuery({
    queryKey: ['inventory', 'units'],
    queryFn: inventoryApi.units,
  })

  const saveIngredient = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        sku: sku.trim() || undefined,
        unit,
        reorder_level: Number(reorderLevel) || 0,
        cost_per_unit: Number(costPerUnit) || 0,
      }
      return editTarget
        ? inventoryApi.updateIngredient(editTarget.id, payload)
        : inventoryApi.createIngredient(payload)
    },
    onSuccess: () => {
      toast.success(editTarget ? `${itemTitle} updated` : `${itemTitle} created`)
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      setIngredientDialogOpen(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const adjustMutation = useMutation({
    mutationFn: () =>
      inventoryApi.adjustStock({
        ingredient_id: adjustTarget!.id,
        quantity: Number(adjustQty),
        notes: adjustNotes.trim() || 'Manual stock adjustment',
      }),
    onSuccess: () => {
      toast.success('Stock adjusted')
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      setAdjustTarget(null)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const transferMutation = useMutation({
    mutationFn: () =>
      inventoryApi.transferStock({
        ingredient_id: transferTarget!.id,
        to_branch_id: Number(toBranchId),
        quantity: Number(transferQty),
        notes: transferNotes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Stock transferred to destination branch')
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      setTransferTarget(null)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const openCreate = () => {
    setEditTarget(null)
    setName('')
    setSku('')
    const availableUnits = unitsQuery.data ?? []
    const preferred = availableUnits.find(
      (u) => u.abbreviation.toLowerCase() === preset.defaultUnit.toLowerCase(),
    )
    setUnit(preferred?.abbreviation ?? availableUnits[0]?.abbreviation ?? preset.defaultUnit)
    setReorderLevel(preset.defaultReorderLevel)
    setCostPerUnit('0')
    setIngredientDialogOpen(true)
  }

  const openEdit = (item: Ingredient) => {
    setEditTarget(item)
    setName(item.name)
    setSku(item.sku ?? '')
    setUnit(item.unit)
    setReorderLevel(String(item.reorder_level))
    setCostPerUnit(String(item.cost_per_unit))
    setIngredientDialogOpen(true)
  }

  const rows = ingredientsQuery.data?.data ?? []
  const lowCount = rows.filter((item) => item.is_low_stock || item.current_stock <= item.reorder_level).length
  const totalValuation = rows.reduce(
    (sum, item) => sum + Number(item.current_stock) * Number(item.cost_per_unit),
    0,
  )
  const otherBranches = (user?.branches ?? []).filter((branch) => branch.id !== activeBranchId)

  const columns: Column<Ingredient>[] = [
    {
      key: 'name',
      header: itemTitle,
      cell: (row) => (
        <div>
          <p className="font-medium text-ink">{row.name}</p>
          <p className="font-mono text-xs text-muted">{row.sku ?? '—'}</p>
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'On hand',
      cell: (row) => {
        const low = row.is_low_stock || row.current_stock <= row.reorder_level
        return (
          <div className="flex items-center gap-2">
            <span className="font-mono font-semibold tabular-nums">
              {Number(row.current_stock).toFixed(2)} {row.unit}
            </span>
            {low ? <Badge variant="warning">Low</Badge> : <Badge variant="success">OK</Badge>}
          </div>
        )
      },
    },
    {
      key: 'reorder',
      header: 'Reorder level',
      hideBelow: 'md',
      cell: (row) => (
        <span className="font-mono text-xs text-muted">
          {Number(row.reorder_level).toFixed(2)} {row.unit}
        </span>
      ),
    },
    {
      key: 'cost',
      header: 'Unit cost',
      hideBelow: 'md',
      cell: (row) => (
        <span className="font-mono text-sm">
          {formatCurrency(row.cost_per_unit, currency)} / {row.unit}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        canManage ? (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setAdjustTarget(row)
                setAdjustQty('')
                setAdjustNotes('')
              }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> Adjust
            </Button>
            {otherBranches.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setTransferTarget(row)
                  setToBranchId(String(otherBranches[0].id))
                  setTransferQty('')
                  setTransferNotes('')
                }}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" /> Transfer
              </Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={() => openEdit(row)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Stock levels"
        description={
          isRestaurant
            ? 'Track raw ingredients, reorder thresholds, stock adjustments, and branch transfers.'
            : 'Track stock items, reorder thresholds, stock adjustments, and branch transfers.'
        }
        actions={
          canManage ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add {itemLabel}
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={`Active ${itemLabel}s`} value={ingredientsQuery.data?.meta?.total ?? rows.length} icon={<Boxes className="h-4 w-4" />} />
        <StatCard label="Low-stock alerts" value={lowCount} icon={<AlertTriangle className="h-4 w-4" />} tone={lowCount > 0 ? 'accent' : 'default'} />
        <StatCard label="Page stock value" value={formatCurrency(totalValuation, currency)} tone="default" />
      </div>

      <Card>
        <CardHeader>
          <SearchInput
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
            placeholder={`Search ${itemLabel} or SKU...`}
            className="w-72"
          />
          <Switch
            checked={lowStockOnly}
            onChange={(checked) => {
              setLowStockOnly(checked)
              setPage(1)
            }}
            label="Low stock only"
          />
        </CardHeader>
        <CardContent className="p-0">
          {ingredientsQuery.isError ? (
            <ErrorState
              title="Could not load inventory"
              description={normalizeApiError(ingredientsQuery.error).message}
              onRetry={() => ingredientsQuery.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={rows}
              loading={ingredientsQuery.isLoading}
              rowKey={(row) => row.id}
              emptyIcon={<Boxes />}
              emptyTitle={`No ${itemLabel}s found`}
              emptyDescription={
                isRestaurant
                  ? 'Add raw ingredients to track stock and link them to recipes.'
                  : 'Add stock items to track inventory levels, reorder thresholds, and transfers.'
              }
            />
          )}
        </CardContent>
        {ingredientsQuery.data?.meta ? (
          <Pagination page={page} meta={ingredientsQuery.data.meta} onPageChange={setPage} />
        ) : null}
      </Card>

      <Dialog open={ingredientDialogOpen} onOpenChange={setIngredientDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editTarget ? `Edit ${itemLabel}` : `Add ${itemLabel}`}</DialogTitle>
            <DialogDescription>Configure unit, reorder alert threshold, and unit cost.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              saveIngredient.mutate()
            }}
          >
            <FormField label={`${itemTitle} name`} required>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder={preset.stockPlaceholder}
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="SKU">
                <Input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="Auto-generated if blank" />
              </FormField>
              <FormField label="Unit" required>
                <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
                  {(unitsQuery.data ?? [
                    { id: 1, name: 'Kilogram', abbreviation: 'kg' },
                    { id: 2, name: 'Gram', abbreviation: 'g' },
                    { id: 3, name: 'Litre', abbreviation: 'l' },
                    { id: 4, name: 'Piece', abbreviation: 'pcs' },
                  ]).map((item) => (
                    <option key={item.id} value={item.abbreviation}>
                      {item.name} ({item.abbreviation})
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Reorder level" required>
                <Input type="number" step="0.001" min="0" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} required />
              </FormField>
              <FormField label="Cost per unit" required>
                <Input type="number" step="0.01" min="0" value={costPerUnit} onChange={(e) => setCostPerUnit(e.target.value)} required />
              </FormField>
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setIngredientDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saveIngredient.isPending}>
                {editTarget ? 'Save changes' : `Create ${itemLabel}`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(adjustTarget)} onOpenChange={(open) => !open && setAdjustTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust stock · {adjustTarget?.name}</DialogTitle>
            <DialogDescription>
              Use positive values to add stock or negative values to deduct stock.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              adjustMutation.mutate()
            }}
          >
            <FormField label={`Quantity delta (${adjustTarget?.unit ?? ''})`} required>
              <Input
                type="number"
                step="0.001"
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                placeholder="e.g. 5 or -2.5"
                required
              />
            </FormField>
            <FormField label="Reason / notes" required>
              <Input
                value={adjustNotes}
                onChange={(e) => setAdjustNotes(e.target.value)}
                placeholder="Physical stock count reconciliation"
                required
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setAdjustTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={adjustMutation.isPending}>
                Apply adjustment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(transferTarget)} onOpenChange={(open) => !open && setTransferTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer stock · {transferTarget?.name}</DialogTitle>
            <DialogDescription>Move stock from your active branch to another branch.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              transferMutation.mutate()
            }}
          >
            <FormField label="Destination branch" required>
              <Select value={toBranchId} onChange={(e) => setToBranchId(e.target.value)} required>
                {otherBranches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label={`Quantity (${transferTarget?.unit ?? ''})`} required>
              <Input
                type="number"
                step="0.001"
                min="0.001"
                value={transferQty}
                onChange={(e) => setTransferQty(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Notes">
              <Input value={transferNotes} onChange={(e) => setTransferNotes(e.target.value)} placeholder="Branch replenishment" />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setTransferTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={transferMutation.isPending}>
                Confirm transfer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
