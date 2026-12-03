import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, DataTable, StatusBadge, type Column } from '@/components/ui'
import { formatCurrency, formatDateTime, titleCase } from '@/lib/utils'
import type { Order } from '@/types'

interface Props {
  orders?: Order[]
  loading?: boolean
  currency?: string
}

export function RecentOrdersTable({ orders = [], loading, currency = 'NPR' }: Props) {
  const navigate = useNavigate()

  const columns: Column<Order>[] = [
    {
      key: 'order',
      header: 'Order',
      cell: (row) => (
        <div>
          <Link to={`/app/orders/${row.id}`} className="font-semibold text-forest hover:underline" onClick={(e) => e.stopPropagation()}>
            {row.order_number}
          </Link>
          <p className="text-xs text-muted">{titleCase(row.type)}</p>
        </div>
      ),
    },
    {
      key: 'table',
      header: 'Table',
      cell: (row) => <span className="text-muted">{row.table?.number ? `Table ${row.table.number}` : row.type === 'takeaway' ? 'Takeaway' : '—'}</span>,
      hideBelow: 'md',
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      cell: (row) => <span className="font-medium text-ink">{formatCurrency(row.total, currency)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'time',
      header: 'Time',
      cell: (row) => <span className="text-muted">{formatDateTime(row.created_at)}</span>,
      hideBelow: 'lg',
    },
  ]

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Recent orders</CardTitle>
          <CardDescription>Latest order activity from the active branch scope.</CardDescription>
        </div>
        <Link to="/app/orders" className="inline-flex items-center gap-1 text-sm font-medium text-forest hover:underline">
          View all <ArrowRight className="h-4 w-4" />
        </Link>
      </CardHeader>
      <CardContent className="p-0">
        <DataTable
          columns={columns}
          data={orders}
          loading={loading}
          rowKey={(row) => row.id}
          onRowClick={(row) => navigate(`/app/orders/${row.id}`)}
          emptyTitle="No recent orders"
          emptyDescription="New orders will appear here as your team takes them."
        />
      </CardContent>
    </Card>
  )
}
