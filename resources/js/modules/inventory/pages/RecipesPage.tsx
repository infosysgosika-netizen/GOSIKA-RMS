import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react'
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
  Textarea,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { PERMISSIONS } from '@/lib/permissions'
import { productApi } from '@/modules/products/api'
import { useAuthStore } from '@/stores/auth-store'
import { inventoryApi } from '../api'
import type { RecipeRecord } from '../types'

interface LineDraft {
  ingredient_id: string
  quantity: string
  unit: string
}

export default function RecipesPage() {
  const queryClient = useQueryClient()
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.INVENTORY_MANAGE))
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<RecipeRecord | null>(null)
  const [productId, setProductId] = useState('')
  const [name, setName] = useState('')
  const [yieldQty, setYieldQty] = useState('1')
  const [instructions, setInstructions] = useState('')
  const [lines, setLines] = useState<LineDraft[]>([])

  const recipesQuery = useQuery({
    queryKey: ['inventory', 'recipes', { search, page }],
    queryFn: () => inventoryApi.listRecipes({ search: search || undefined, page, per_page: 20 }),
  })

  const productsQuery = useQuery({
    queryKey: ['products', 'recipe-options'],
    queryFn: () => productApi.list({ per_page: 100 }),
  })

  const ingredientsQuery = useQuery({
    queryKey: ['inventory', 'ingredients', 'options'],
    queryFn: () => inventoryApi.listIngredients({ per_page: 100 }),
  })

  const ingredients = ingredientsQuery.data?.data ?? []

  const openCreate = () => {
    setEditTarget(null)
    const firstProduct = productsQuery.data?.data?.[0]
    const firstIngredient = ingredients[0]
    setProductId(firstProduct ? String(firstProduct.id) : '')
    setName(firstProduct ? `${firstProduct.name} recipe` : '')
    setYieldQty('1')
    setInstructions('')
    setLines(
      firstIngredient
        ? [{ ingredient_id: String(firstIngredient.id), quantity: '0.1', unit: firstIngredient.unit }]
        : [],
    )
    setDialogOpen(true)
  }

  const openEdit = (recipe: RecipeRecord) => {
    setEditTarget(recipe)
    setProductId(String(recipe.product_id))
    setName(recipe.name)
    setYieldQty(String(recipe.yield_quantity))
    setInstructions(recipe.instructions ?? '')
    setLines(
      recipe.items.map((item) => ({
        ingredient_id: String(item.ingredient_id),
        quantity: String(item.quantity),
        unit: item.unit,
      })),
    )
    setDialogOpen(true)
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        product_id: Number(productId),
        name: name.trim(),
        yield_quantity: Number(yieldQty) || 1,
        instructions: instructions.trim() || undefined,
        items: lines.map((line) => ({
          ingredient_id: Number(line.ingredient_id),
          quantity: Number(line.quantity) || 0,
          unit: line.unit || 'kg',
        })),
      }
      return editTarget
        ? inventoryApi.updateRecipe(editTarget.id, payload)
        : inventoryApi.createRecipe(payload)
    },
    onSuccess: () => {
      toast.success(editTarget ? 'Recipe updated (new version saved)' : 'Recipe created')
      queryClient.invalidateQueries({ queryKey: ['inventory', 'recipes'] })
      setDialogOpen(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const columns: Column<RecipeRecord>[] = [
    {
      key: 'name',
      header: 'Recipe',
      cell: (row) => (
        <div>
          <p className="font-medium text-ink">{row.name}</p>
          <p className="text-xs text-muted">{row.product?.name ?? `Product #${row.product_id}`}</p>
        </div>
      ),
    },
    {
      key: 'version',
      header: 'Version',
      cell: (row) => <Badge variant="forest">v{row.version}</Badge>,
    },
    {
      key: 'yield',
      header: 'Yield',
      cell: (row) => <span className="font-mono text-sm">{row.yield_quantity}</span>,
    },
    {
      key: 'ingredients',
      header: 'Ingredients',
      hideBelow: 'md',
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.items.map((item, idx) => (
            <Badge key={idx} variant="neutral">
              {item.ingredient_name ?? `#${item.ingredient_id}`}: {item.quantity} {item.unit}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        canManage ? (
          <Button variant="ghost" size="sm" onClick={() => openEdit(row)}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Recipes & ingredients"
        description="Define menu product recipes for automatic transactional stock deduction when orders complete."
        actions={
          canManage ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> New recipe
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
            placeholder="Search recipes or menu products..."
            className="w-72"
          />
        </CardHeader>
        <CardContent className="p-0">
          {recipesQuery.isError ? (
            <ErrorState
              title="Could not load recipes"
              description={normalizeApiError(recipesQuery.error).message}
              onRetry={() => recipesQuery.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={recipesQuery.data?.data ?? []}
              loading={recipesQuery.isLoading}
              rowKey={(row) => row.id}
              emptyIcon={<BookOpen />}
              emptyTitle="No recipes defined yet"
              emptyDescription="Link menu items to raw ingredients so kitchen sales deduct inventory accurately."
            />
          )}
        </CardContent>
        {recipesQuery.data?.meta ? (
          <Pagination page={page} meta={recipesQuery.data.meta} onPageChange={setPage} />
        ) : null}
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{editTarget ? 'Edit recipe' : 'Create recipe'}</DialogTitle>
            <DialogDescription>
              Specify ingredient quantities consumed per yield unit.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              saveMutation.mutate()
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Menu product" required>
                <Select
                  value={productId}
                  onChange={(e) => {
                    setProductId(e.target.value)
                    const chosen = productsQuery.data?.data?.find((p) => String(p.id) === e.target.value)
                    if (chosen && !editTarget) setName(`${chosen.name} recipe`)
                  }}
                  required
                >
                  {(productsQuery.data?.data ?? []).map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Yield quantity" required>
                <Input type="number" step="0.01" min="0.01" value={yieldQty} onChange={(e) => setYieldQty(e.target.value)} required />
              </FormField>
            </div>
            <FormField label="Recipe name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </FormField>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-ink">Ingredient lines</span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const ing = ingredients[0]
                    if (!ing) return
                    setLines([...lines, { ingredient_id: String(ing.id), quantity: '0.1', unit: ing.unit }])
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add ingredient
                </Button>
              </div>
              {lines.map((line, index) => (
                <div key={index} className="grid grid-cols-[1fr_110px_80px_36px] items-center gap-2">
                  <Select
                    value={line.ingredient_id}
                    onChange={(e) => {
                      const ing = ingredients.find((i) => String(i.id) === e.target.value)
                      const next = [...lines]
                      next[index] = { ...line, ingredient_id: e.target.value, unit: ing?.unit ?? line.unit }
                      setLines(next)
                    }}
                  >
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name}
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
                    required
                  />
                  <Input
                    value={line.unit}
                    onChange={(e) => {
                      const next = [...lines]
                      next[index] = { ...line, unit: e.target.value }
                      setLines(next)
                    }}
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

            <FormField label="Preparation instructions">
              <Textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={2} />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saveMutation.isPending}>
                Save recipe
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
