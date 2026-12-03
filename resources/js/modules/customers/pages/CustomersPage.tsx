import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Eye,
  Mail,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { PERMISSIONS } from '@/lib/permissions'
import { cn, formatCurrency, formatDateTime, formatNumber, friendlyDate } from '@/lib/utils'
import { normalizeApiError } from '@/lib/api/client'
import {
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  ErrorState,
  PageHeader,
  Pagination,
  SearchInput,
  type Column,
  type SortState,
} from '@/components/ui'
import type { Customer } from '@/types'
import { customerApi, customerKeys } from '@/modules/customers/api'
import type { CustomerListParams } from '@/modules/customers/types'
import { CustomerFormDialog } from '@/modules/customers/components/CustomerFormDialog'
import { CustomerDetailDialog } from '@/modules/customers/components/CustomerDetailDialog'

const SORT_KEYS: Record<string, string> = {
  name: 'name',
  orders: 'orders_count',
  total_spent: 'total_spent',
  last_order: 'last_order_at',
}

export default function CustomersPage() {
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.CUSTOMER_MANAGE))

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<SortState>({ key: 'last_order', dir: 'desc' })
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchInput])

  const params = useMemo<CustomerListParams>(
    () => ({
      search: search || undefined,
      page,
      per_page: 15,
      sort_by: SORT_KEYS[sort.key] ?? sort.key,
      sort_dir: sort.dir,
    }),
    [search, page, sort],
  )

  const customersQuery = useQuery({
    queryKey: customerKeys.list(params),
    queryFn: () => customerApi.list(params),
    placeholderData: (previous) => previous,
  })

  const customers = customersQuery.data?.data ?? []
  const meta = customersQuery.data?.meta

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (customer: Customer) => {
    setSelectedId(null)
    setEditing(customer)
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

  const columns: Column<Customer>[] = [
    {
      key: 'name',
      header: 'Customer',
      sortable: true,
      cell: (customer) => (
        <div className="flex min-w-[220px] items-center gap-3">
          <Avatar name={customer.name} size="md" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{customer.name}</p>
            <p className="mt-0.5 text-[11px] text-muted">
              {customer.address || `Joined ${formatDateTime(customer.created_at)}`}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      hideBelow: 'md',
      cell: (customer) => (
        <div className="space-y-0.5 text-xs">
          <p className="text-ink">{customer.phone || 'No phone'}</p>
          <p className="flex items-center gap-1 text-muted">
            <Mail className="h-3 w-3" /> {customer.email || 'No email'}
          </p>
        </div>
      ),
    },
    {
      key: 'orders',
      header: 'Orders',
      align: 'center',
      sortable: true,
      hideBelow: 'sm',
      cell: (customer) => (
        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-line bg-canvas px-1.5 text-[11px] font-semibold tabular-nums text-ink">
          {formatNumber(customer.orders_count)}
        </span>
      ),
    },
    {
      key: 'total_spent',
      header: 'Total spent',
      align: 'right',
      sortable: true,
      cell: (customer) => (
        <span className="font-semibold tabular-nums text-ink">
          {formatCurrency(customer.total_spent, currency)}
        </span>
      ),
    },
    {
      key: 'loyalty',
      header: 'Loyalty',
      align: 'right',
      hideBelow: 'lg',
      cell: (customer) => (
        <Badge variant={customer.loyalty_points > 0 ? 'accent' : 'outline'}>
          <Sparkles className="h-3 w-3" /> {formatNumber(customer.loyalty_points)}
        </Badge>
      ),
    },
    {
      key: 'last_order',
      header: 'Last order',
      sortable: true,
      hideBelow: 'lg',
      cell: (customer) => (
        <span className="text-xs text-muted">{friendlyDate(customer.last_order_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (customer) => (
        <div onClick={(event) => event.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Customer actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Customer</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => setSelectedId(customer.id)}>
                <Eye className="h-4 w-4 text-muted" /> View profile
              </DropdownMenuItem>
              {canManage ? (
                <DropdownMenuItem onSelect={() => openEdit(customer)}>
                  <Pencil className="h-4 w-4 text-muted" /> Edit customer
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ]

  return (
    <div className="page-container">
      <PageHeader
        eyebrow="Guestbook"
        title="Customers"
        description="Guest profiles, lifetime value and visit history — so regulars are recognised and remembered."
        actions={
          <>
            <Button variant="secondary" onClick={() => customersQuery.refetch()} disabled={customersQuery.isFetching}>
              <RefreshCw className={cn('h-4 w-4', customersQuery.isFetching && 'animate-spin')} />
              Refresh
            </Button>
            {canManage ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add customer
              </Button>
            ) : null}
          </>
        }
      >
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-info" />
            <span className="font-semibold text-ink">{formatNumber(meta?.total ?? customers.length)}</span> customers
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
          placeholder="Search by name, phone or email…"
          containerClassName="w-full sm:w-80"
        />
      </div>

      <Card className="overflow-hidden">
        {customersQuery.isError ? (
          <ErrorState
            description={normalizeApiError(customersQuery.error).message}
            onRetry={() => customersQuery.refetch()}
          />
        ) : (
          <>
            <DataTable
              columns={columns}
              data={customersQuery.isLoading ? undefined : customers}
              loading={customersQuery.isLoading}
              rowKey={(customer) => customer.id}
              onRowClick={(customer) => setSelectedId(customer.id)}
              sort={sort}
              onSortChange={handleSort}
              emptyTitle={search ? 'No customers match your search' : 'No customers yet'}
              emptyDescription={
                search
                  ? 'Try a different name, phone number or email.'
                  : 'Add a customer to start tracking loyalty and visit history.'
              }
              emptyIcon={<Users />}
              emptyAction={
                canManage
                  ? search
                    ? (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setSearchInput('')
                            setSearch('')
                          }}
                        >
                          Clear search
                        </Button>
                      )
                    : (
                        <Button onClick={openCreate}>
                          <Plus className="h-4 w-4" /> Add customer
                        </Button>
                      )
                  : undefined
              }
            />
            {customers.length > 0 ? (
              <div className="flex justify-center border-t border-line px-4 py-3 sm:justify-end">
                <Pagination meta={meta} page={page} onPageChange={setPage} totalLabel="customers" />
              </div>
            ) : null}
          </>
        )}
      </Card>

      <CustomerDetailDialog
        customerId={selectedId}
        open={Boolean(selectedId)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null)
        }}
        onEdit={openEdit}
        canManage={canManage}
      />

      <CustomerFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditing(null)
        }}
        customer={editing}
      />
    </div>
  )
}
