import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowDownUp } from 'lucide-react'
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  DataTable,
  ErrorState,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { formatDateTime, titleCase } from '@/lib/utils'
import { inventoryApi } from '../api'
import type { StockMovementRecord } from '../types'

export default function StockMovementsPage() {
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [page, setPage] = useState(1)

  const query = useQuery({
    queryKey: ['inventory', 'movements', { search, type, page }],
    queryFn: () =>
      inventoryApi.listMovements({
        search: search || undefined,
        type: type === 'all' ? undefined : type,
        page,
        per_page: 20,
      }),
  })

  const columns: Column<StockMovementRecord>[] = [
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
      key: 'type',
      header: 'Type',
      cell: (row) => <Badge variant="outline">{titleCase(row.type)}</Badge>,
    },
    {
      key: 'quantity',
      header: 'Quantity',
      cell: (row) => {
        const positive = Number(row.quantity) >= 0
        return (
          <span
            className={`font-mono font-semibold tabular-nums ${
              positive ? 'text-[#177245]' : 'text-[#B03A2E]'
            }`}
          >
            {positive ? '+' : ''}
            {Number(row.quantity).toFixed(3)} {row.ingredient?.unit ?? ''}
          </span>
        )
      },
    },
    {
      key: 'notes',
      header: 'Notes',
      hideBelow: 'md',
      cell: (row) => <span className="text-xs text-muted">{row.notes ?? '—'}</span>,
    },
    {
      key: 'created_at',
      header: 'Recorded',
      cell: (row) => <span className="text-xs text-muted">{formatDateTime(row.created_at)}</span>,
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Stock movements"
        description="Complete audit ledger of purchases, recipe deductions, wastage, transfers, and manual adjustments."
      />

      <Card>
        <CardHeader>
          <SearchInput
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
            placeholder="Search ingredient or notes..."
            className="w-72"
          />
          <Select
            value={type}
            onChange={(e) => {
              setType(e.target.value)
              setPage(1)
            }}
            className="w-44"
          >
            <option value="all">All movement types</option>
            <option value="opening">Opening</option>
            <option value="purchase">Purchase</option>
            <option value="sale">Sale deduction</option>
            <option value="adjustment">Adjustment</option>
            <option value="wastage">Wastage</option>
            <option value="transfer_in">Transfer in</option>
            <option value="transfer_out">Transfer out</option>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          {query.isError ? (
            <ErrorState
              title="Could not load stock movements"
              description={normalizeApiError(query.error).message}
              onRetry={() => query.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={query.data?.data ?? []}
              loading={query.isLoading}
              rowKey={(row) => row.id}
              emptyIcon={<ArrowDownUp />}
              emptyTitle="No stock movements yet"
              emptyDescription="Stock changes from sales, purchase orders, and adjustments will appear here."
            />
          )}
        </CardContent>
        {query.data?.meta ? <Pagination page={page} meta={query.data.meta} onPageChange={setPage} /> : null}
      </Card>
    </div>
  )
}
