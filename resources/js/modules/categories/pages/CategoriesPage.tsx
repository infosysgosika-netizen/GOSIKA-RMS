import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Edit3,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Table2,
  Tags,
  Trash2,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { PERMISSIONS } from '@/lib/permissions'
import { cn, formatNumber, titleCase } from '@/lib/utils'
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
  Skeleton,
  Switch,
  type Column,
  type SortState,
} from '@/components/ui'
import type { Category } from '@/types'
import { categoryApi, categoryKeys } from '@/modules/categories/api'
import type { CategoryListParams } from '@/modules/categories/types'
import { CategoryFormDialog } from '@/modules/categories/components/CategoryFormDialog'
import { CategoryThumb } from '@/modules/categories/components/CategoryThumb'

type ViewMode = 'table' | 'grid'

export default function CategoriesPage() {
  const queryClient = useQueryClient()
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.CATEGORY_MANAGE))

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [view, setView] = useState<ViewMode>('grid')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<SortState>({ key: 'sort_order', dir: 'asc' })
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchInput])

  const params = useMemo<CategoryListParams>(
    () => ({
      search: search || undefined,
      page,
      per_page: 18,
      sort_by: sort.key,
      sort_dir: sort.dir,
    }),
    [search, page, sort],
  )

  const categoriesQuery = useQuery({
    queryKey: categoryKeys.list(params),
    queryFn: () => categoryApi.list(params),
    placeholderData: (previous) => previous,
  })

  const categories = categoriesQuery.data?.data ?? []
  const meta = categoriesQuery.data?.meta

  const toggleMutation = useMutation({
    mutationFn: (category: Category) =>
      categoryApi.update(category.id, { is_active: !category.is_active }),
    onSuccess: (_data, category) => {
      toast.success(category.is_active ? 'Category hidden' : 'Category activated')
      queryClient.invalidateQueries({ queryKey: categoryKeys.all })
      queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => categoryApi.remove(id),
    onSuccess: () => {
      toast.success('Category deleted')
      setDeleting(null)
      queryClient.invalidateQueries({ queryKey: categoryKeys.all })
      queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (category: Category) => {
    setEditing(category)
    setFormOpen(true)
  }

  const handleSort = (key: string) => {
    setPage(1)
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' },
    )
  }

  const columns: Column<Category>[] = [
    {
      key: 'name',
      header: 'Category',
      sortable: true,
      cell: (category) => (
        <div className="flex min-w-[200px] items-center gap-3">
          <CategoryThumb name={category.name} src={category.image_url} />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{category.name}</p>
            <p className="mt-0.5 max-w-[280px] truncate text-[11px] text-muted">
              {category.description || 'No description'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'slug',
      header: 'Slug',
      hideBelow: 'md',
      cell: (category) => <span className="font-mono text-xs text-muted">{category.slug}</span>,
    },
    {
      key: 'sort_order',
      header: 'Order',
      align: 'center',
      sortable: true,
      cell: (category) => (
        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-line bg-canvas px-1.5 text-[11px] font-semibold tabular-nums text-muted">
          {category.sort_order}
        </span>
      ),
    },
    {
      key: 'products_count',
      header: 'Products',
      align: 'right',
      hideBelow: 'sm',
      cell: (category) => (
        <Badge variant={category.products_count ? 'forest' : 'outline'}>
          {formatNumber(category.products_count ?? 0)}
        </Badge>
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      cell: (category) => (
        <div className="flex items-center gap-2.5" onClick={(event) => event.stopPropagation()}>
          <Switch
            checked={category.is_active}
            onChange={() => toggleMutation.mutate(category)}
            disabled={!canManage || (toggleMutation.isPending && toggleMutation.variables?.id === category.id)}
          />
          <span className={cn('text-xs font-medium', category.is_active ? 'text-[#177245]' : 'text-muted')}>
            {category.is_active ? 'Active' : 'Hidden'}
          </span>
        </div>
      ),
    },
  ]

  if (canManage) {
    columns.push({
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (category) => (
        <CategoryActions
          onEdit={() => openEdit(category)}
          onDelete={() => setDeleting(category)}
        />
      ),
    })
  }

  return (
    <div className="page-container">
      <PageHeader
        eyebrow="Catalog"
        title="Categories"
        description="Keep the menu organised. Categories control grouping and ordering across POS, QR menus and reports."
        actions={
          <>
            <div className="flex h-10 items-center rounded-lg border border-line bg-surface p-0.5 shadow-sm">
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
            </div>
            <Button
              variant="secondary"
              onClick={() => categoriesQuery.refetch()}
              disabled={categoriesQuery.isFetching}
            >
              <RefreshCw className={cn('h-4 w-4', categoriesQuery.isFetching && 'animate-spin')} />
              Refresh
            </Button>
            {canManage ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add category
              </Button>
            ) : null}
          </>
        }
      >
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            <span className="font-semibold text-ink">{formatNumber(meta?.total ?? categories.length)}</span> categories
          </span>
          {search ? (
            <button
              type="button"
              onClick={() => {
                setSearchInput('')
                setSearch('')
                setPage(1)
              }}
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 font-medium text-forest transition-colors hover:bg-soft"
            >
              Clear search
            </button>
          ) : null}
        </div>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3 shadow-card">
        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Search categories…"
          containerClassName="w-full sm:w-80"
        />
        <div className="ml-auto hidden text-xs text-muted sm:block">
          Sorted by <span className="font-medium text-ink">{titleCase(sort.key.replace('_', ' '))}</span>
        </div>
      </div>

      {categoriesQuery.isError ? (
        <Card>
          <ErrorState
            description={normalizeApiError(categoriesQuery.error).message}
            onRetry={() => categoriesQuery.refetch()}
          />
        </Card>
      ) : view === 'table' ? (
        <Card className="overflow-hidden">
          <DataTable
            columns={columns}
            data={categoriesQuery.isLoading ? undefined : categories}
            loading={categoriesQuery.isLoading}
            rowKey={(category) => category.id}
            onRowClick={canManage ? openEdit : undefined}
            sort={sort}
            onSortChange={handleSort}
            emptyTitle={search ? 'No categories match your search' : 'No categories yet'}
            emptyDescription={
              search ? 'Try a different term or clear the search.' : 'Create categories to organise your menu.'
            }
            emptyIcon={<Tags />}
            emptyAction={
              canManage ? (
                search ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSearchInput('')
                      setSearch('')
                    }}
                  >
                    Clear search
                  </Button>
                ) : (
                  <Button onClick={openCreate}>
                    <Plus className="h-4 w-4" /> Add category
                  </Button>
                )
              ) : undefined
            }
          />
          {categories.length > 0 ? (
            <div className="flex justify-center border-t border-line px-4 py-3 sm:justify-end">
              <Pagination meta={meta} page={page} onPageChange={setPage} totalLabel="categories" />
            </div>
          ) : null}
        </Card>
      ) : categoriesQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="card overflow-hidden">
              <Skeleton className="h-28 w-full rounded-none" />
              <div className="space-y-3 p-4">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-8 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : categories.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-soft text-forest">
              <Tags className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-ink">
              {search ? 'No categories match your search' : 'No categories yet'}
            </h3>
            <p className="mt-1 max-w-sm text-[13px] text-muted">
              {search
                ? 'Try a different term or clear the search.'
                : 'Create categories to organise your menu into sections.'}
            </p>
            <div className="mt-5">
              {canManage ? (
                <Button onClick={search ? () => setSearchInput('') : openCreate} variant={search ? 'secondary' : 'primary'}>
                  {search ? 'Clear search' : <><Plus className="h-4 w-4" /> Add category</>}
                </Button>
              ) : null}
            </div>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <div
                key={category.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:border-forest/25 hover:shadow-pop"
              >
                <div className="relative flex h-28 items-center justify-center overflow-hidden bg-soft/60">
                  {category.image_url ? (
                    <img src={category.image_url} alt={category.name} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-lg font-semibold text-forest shadow-sm">
                      {category.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <span className="absolute left-3 top-3">
                    <Badge variant={category.is_active ? 'success' : 'neutral'} dot>
                      {category.is_active ? 'Active' : 'Hidden'}
                    </Badge>
                  </span>
                  {canManage ? (
                    <div className="absolute right-2 top-2">
                      <CategoryActions onEdit={() => openEdit(category)} onDelete={() => setDeleting(category)} />
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{category.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted">{category.slug}</p>
                    </div>
                    <Badge variant="forest">{formatNumber(category.products_count ?? 0)} items</Badge>
                  </div>
                  <p className="mt-2 line-clamp-2 min-h-[2.2rem] text-xs leading-relaxed text-muted">
                    {category.description || 'No description added.'}
                  </p>
                  <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                    <span className="text-[11px] text-muted">Sort order {category.sort_order}</span>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={category.is_active}
                        onChange={() => toggleMutation.mutate(category)}
                        disabled={
                          !canManage ||
                          (toggleMutation.isPending && toggleMutation.variables?.id === category.id)
                        }
                      />
                      <span className="text-[11px] font-medium text-muted">Visible</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex justify-center sm:justify-end">
            <Pagination meta={meta} page={page} onPageChange={setPage} totalLabel="categories" />
          </div>
        </>
      )}

      <CategoryFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditing(null)
        }}
        category={editing}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={`Delete ${deleting?.name ?? 'category'}?`}
        description={
          deleting?.products_count
            ? `${deleting.products_count} product(s) currently use this category. Reassign them first or they may become uncategorised.`
            : 'This category will be removed from the menu. This action cannot be undone.'
        }
        confirmLabel="Delete category"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleting) deleteMutation.mutate(deleting.id)
        }}
      />
    </div>
  )
}

function CategoryActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div onClick={(event) => event.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Category actions">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>Manage category</DropdownMenuLabel>
          <DropdownMenuItem onSelect={onEdit}>
            <Edit3 className="h-4 w-4 text-muted" /> Edit category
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
