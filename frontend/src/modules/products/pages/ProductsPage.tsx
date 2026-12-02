import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Boxes,
  ChevronDown,
  Clock3,
  Edit3,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Table2,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { PERMISSIONS } from '@/lib/permissions'
import { cn, formatCurrency, formatNumber, titleCase } from '@/lib/utils'
import { normalizeApiError } from '@/lib/api/client'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  ErrorState,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  Skeleton,
  type Column,
  type SortState,
} from '@/components/ui'
import type { Product } from '@/types'
import { categoryApi } from '@/modules/categories/api'
import { productApi, productKeys } from '@/modules/products/api'
import type { ProductListParams } from '@/modules/products/types'
import { ProductFormDialog } from '@/modules/products/components/ProductFormDialog'
import { ProductThumb } from '@/modules/products/components/ProductThumb'

type ViewMode = 'table' | 'grid'
type AvailabilityFilter = 'all' | 'available' | 'unavailable'

const SORT_KEYS: Record<string, string> = {
  name: 'name',
  price: 'price',
  prep_time: 'preparation_time',
}

export default function ProductsPage() {
  const queryClient = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.PRODUCT_MANAGE))

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [availability, setAvailability] = useState<AvailabilityFilter>('all')
  const [view, setView] = useState<ViewMode>('table')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<SortState>({ key: 'name', dir: 'asc' })
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchInput])

  const params = useMemo<ProductListParams>(
    () => ({
      search: search || undefined,
      category_id: categoryId || undefined,
      is_available:
        availability === 'available' ? true : availability === 'unavailable' ? false : undefined,
      page,
      per_page: 15,
      sort_by: SORT_KEYS[sort.key] ?? sort.key,
      sort_dir: sort.dir,
    }),
    [search, categoryId, availability, page, sort],
  )

  const productsQuery = useQuery({
    queryKey: productKeys.list(params),
    queryFn: () => productApi.list(params),
    placeholderData: (previous) => previous,
  })

  const categoriesQuery = useQuery({
    queryKey: ['categories', 'options'],
    queryFn: () => categoryApi.list({ per_page: 100 }),
  })

  const categories = categoriesQuery.data?.data ?? []
  const products = productsQuery.data?.data ?? []
  const meta = productsQuery.data?.meta
  const activeFilters =
    Boolean(search) || Boolean(categoryId) || availability !== 'all'

  const deleteMutation = useMutation({
    mutationFn: (id: number) => productApi.remove(id),
    onSuccess: () => {
      toast.success('Product deleted')
      setDeleting(null)
      queryClient.invalidateQueries({ queryKey: productKeys.all })
      queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (product: Product) => {
    setEditing(product)
    setFormOpen(true)
  }

  const clearFilters = () => {
    setSearchInput('')
    setSearch('')
    setCategoryId('')
    setAvailability('all')
    setPage(1)
  }

  const handleSort = (key: string) => {
    setPage(1)
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' },
    )
  }

  const columns: Column<Product>[] = [
    {
      key: 'name',
      header: 'Product',
      sortable: true,
      cell: (product) => (
        <div className="flex min-w-[220px] items-center gap-3">
          <ProductThumb name={product.name} src={product.image_url} />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{product.name}</p>
            <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-muted">
              {product.sku || 'No SKU'}
              {product.is_featured ? <Badge variant="accent">Featured</Badge> : null}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      hideBelow: 'md',
      cell: (product) => (
        <span className="text-sm text-muted">{product.category?.name ?? '—'}</span>
      ),
    },
    {
      key: 'price',
      header: 'Price / cost',
      align: 'right',
      sortable: true,
      cell: (product) => (
        <div>
          <p className="font-semibold tabular-nums text-ink">{formatCurrency(product.price, currency)}</p>
          <p className="text-[11px] tabular-nums text-muted">Cost {formatCurrency(product.cost_price, currency)}</p>
        </div>
      ),
    },
    {
      key: 'tax',
      header: 'Tax',
      align: 'right',
      hideBelow: 'lg',
      cell: (product) => <span className="tabular-nums text-muted">{formatNumber(product.tax_rate)}%</span>,
    },
    {
      key: 'availability',
      header: 'Availability',
      cell: (product) =>
        product.is_available ? (
          <Badge variant="success" dot>
            Available
          </Badge>
        ) : (
          <Badge variant="neutral" dot>
            Unavailable
          </Badge>
        ),
    },
    {
      key: 'variants',
      header: 'Variants / modifiers',
      hideBelow: 'xl',
      cell: (product) => (
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <Boxes className="h-3.5 w-3.5" /> {product.variants?.length ?? 0}
          </span>
          <span className="inline-flex items-center gap-1">
            <UtensilsCrossed className="h-3.5 w-3.5" /> {product.modifiers?.length ?? 0}
          </span>
        </div>
      ),
    },
    {
      key: 'prep_time',
      header: 'Prep',
      align: 'right',
      sortable: true,
      hideBelow: 'lg',
      cell: (product) => (
        <span className="inline-flex items-center justify-end gap-1 tabular-nums text-muted">
          <Clock3 className="h-3.5 w-3.5" /> {product.preparation_time ?? 0}m
        </span>
      ),
    },
  ]

  if (canManage) {
    columns.push({
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (product) => (
        <ProductActions
          onEdit={() => openEdit(product)}
          onDelete={() => setDeleting(product)}
        />
      ),
    })
  }

  return (
    <div className="page-container">
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description="Your menu engine — pricing, variants, modifiers and availability in one place."
        actions={
          <>
            <div className="flex h-10 items-center rounded-lg border border-line bg-surface p-0.5 shadow-sm">
              <button
                type="button"
                onClick={() => setView('table')}
                aria-label="Table view"
                aria-pressed={view === 'table'}
                className={cn(
                  'flex h-9 w-9 items-center justify-center rounded-md transition-colors',
                  view === 'table' ? 'bg-soft text-forest' : 'text-muted hover:text-ink',
                )}
              >
                <Table2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setView('grid')}
                aria-label="Grid view"
                aria-pressed={view === 'grid'}
                className={cn(
                  'flex h-9 w-9 items-center justify-center rounded-md transition-colors',
                  view === 'grid' ? 'bg-soft text-forest' : 'text-muted hover:text-ink',
                )}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
            <Button variant="secondary" size="md" onClick={() => productsQuery.refetch()} disabled={productsQuery.isFetching}>
              <RefreshCw className={cn('h-4 w-4', productsQuery.isFetching && 'animate-spin')} />
              Refresh
            </Button>
            {canManage ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add product
              </Button>
            ) : null}
          </>
        }
      >
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-forest" />
            <span className="font-semibold text-ink">{formatNumber(meta?.total ?? products.length)}</span> products
          </span>
          {activeFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 font-medium text-forest transition-colors hover:bg-soft"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3 shadow-card">
        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Search name, SKU or barcode…"
          containerClassName="w-full sm:w-72"
        />
        <Select
          value={categoryId}
          onChange={(event) => {
            setCategoryId(event.target.value)
            setPage(1)
          }}
          className="w-full sm:w-44"
          aria-label="Filter by category"
        >
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
        <Select
          value={availability}
          onChange={(event) => {
            setAvailability(event.target.value as AvailabilityFilter)
            setPage(1)
          }}
          className="w-full sm:w-40"
          aria-label="Filter by availability"
        >
          <option value="all">Any availability</option>
          <option value="available">Available</option>
          <option value="unavailable">Unavailable</option>
        </Select>
        <div className="ml-auto hidden text-xs text-muted sm:block">
          Sorted by <span className="font-medium text-ink">{titleCase(sort.key)}</span> · {sort.dir === 'asc' ? 'A–Z' : 'Z–A'}
        </div>
      </div>

      {productsQuery.isError ? (
        <Card>
          <ErrorState description={normalizeApiError(productsQuery.error).message} onRetry={() => productsQuery.refetch()} />
        </Card>
      ) : view === 'table' ? (
        <Card className="overflow-hidden">
          <DataTable
            columns={columns}
            data={productsQuery.isLoading ? undefined : products}
            loading={productsQuery.isLoading}
            rowKey={(product) => product.id}
            onRowClick={canManage ? openEdit : undefined}
            sort={sort}
            onSortChange={handleSort}
            emptyTitle={activeFilters ? 'No products match these filters' : 'No products yet'}
            emptyDescription={
              activeFilters
                ? 'Try a different search or clear the filters.'
                : 'Build your menu by adding your first product.'
            }
            emptyIcon={<UtensilsCrossed />}
            emptyAction={
              canManage ? (
                activeFilters ? (
                  <Button variant="secondary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : (
                  <Button onClick={openCreate}>
                    <Plus className="h-4 w-4" /> Add product
                  </Button>
                )
              ) : undefined
            }
          />
          {products.length > 0 ? (
            <div className="flex justify-center border-t border-line px-4 py-3 sm:justify-end">
              <Pagination meta={meta} page={page} onPageChange={setPage} totalLabel="products" />
            </div>
          ) : null}
        </Card>
      ) : productsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="card overflow-hidden">
              <Skeleton className="h-32 w-full rounded-none" />
              <div className="space-y-3 p-4">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-8 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-soft text-forest">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-ink">
              {activeFilters ? 'No products match these filters' : 'No products yet'}
            </h3>
            <p className="mt-1 max-w-sm text-[13px] text-muted">
              {activeFilters ? 'Try a different search or clear the filters.' : 'Build your menu by adding your first product.'}
            </p>
            <div className="mt-5">
              {activeFilters ? (
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : canManage ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" /> Add product
                </Button>
              ) : null}
            </div>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((product) => (
              <ProductGridCard
                key={product.id}
                product={product}
                currency={currency}
                onEdit={() => openEdit(product)}
                onDelete={() => setDeleting(product)}
                canManage={canManage}
              />
            ))}
          </div>
          <div className="mt-4 flex justify-center sm:justify-end">
            <Pagination meta={meta} page={page} onPageChange={setPage} totalLabel="products" />
          </div>
        </>
      )}

      <ProductFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditing(null)
        }}
        product={editing}
        categories={categories}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={`Delete ${deleting?.name ?? 'product'}?`}
        description="This removes the product from your menu and POS. Existing orders keep their snapshot of this item."
        confirmLabel="Delete product"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleting) deleteMutation.mutate(deleting.id)
        }}
      />
    </div>
  )
}

function ProductActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div onClick={(event) => event.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Product actions">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>Manage product</DropdownMenuLabel>
          <DropdownMenuItem onSelect={onEdit}>
            <Edit3 className="h-4 w-4 text-muted" /> Edit product
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="danger" onSelect={onDelete}>
            <Trash2 className="h-4 w-4" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function ProductGridCard({
  product,
  currency,
  canManage,
  onEdit,
  onDelete,
}: {
  product: Product
  currency: string
  canManage: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <div
      role={canManage ? 'button' : undefined}
      tabIndex={canManage ? 0 : undefined}
      onClick={canManage ? onEdit : undefined}
      onKeyDown={
        canManage
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onEdit()
              }
            }
          : undefined
      }
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card transition-all',
        canManage && 'cursor-pointer hover:-translate-y-0.5 hover:border-forest/25 hover:shadow-pop',
      )}
    >
      <div className="relative flex h-32 items-center justify-center overflow-hidden bg-soft/60">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-lg font-semibold text-forest shadow-sm">
            {product.name.slice(0, 2).toUpperCase()}
          </span>
        )}
        <span className="absolute left-3 top-3">
          {product.is_available ? (
            <Badge variant="success" dot>Available</Badge>
          ) : (
            <Badge variant="neutral" dot>Unavailable</Badge>
          )}
        </span>
        {canManage ? (
          <div className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100">
            <ProductActions onEdit={onEdit} onDelete={onDelete} />
          </div>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{product.name}</p>
            <p className="mt-0.5 font-mono text-[11px] text-muted">{product.sku || 'No SKU'}</p>
          </div>
          <p className="shrink-0 text-sm font-semibold tabular-nums text-forest">
            {formatCurrency(product.price, currency)}
          </p>
        </div>
        <p className="mt-1 text-xs text-muted">
          {product.category?.name ?? 'Uncategorised'} · Cost {formatCurrency(product.cost_price, currency)}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1">
            <Boxes className="h-3.5 w-3.5" /> {product.variants?.length ?? 0} variants
          </span>
          <span className="text-line">•</span>
          <span className="inline-flex items-center gap-1">
            <UtensilsCrossed className="h-3.5 w-3.5" /> {product.modifiers?.length ?? 0} modifiers
          </span>
          <span className="ml-auto inline-flex items-center gap-1">
            <Clock3 className="h-3.5 w-3.5" /> {product.preparation_time ?? 0}m
          </span>
        </div>
      </div>
    </div>
  )
}
