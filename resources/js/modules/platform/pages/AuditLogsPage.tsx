import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  DataTable,
  ErrorState,
  Input,
  PageHeader,
  Pagination,
  SearchInput,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { formatDateTime } from '@/lib/utils'
import { platformApi } from '../api'
import type { AuditLog } from '../types'

export default function AuditLogsPage() {
  const [action, setAction] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)

  const query = useQuery({
    queryKey: ['platform', 'audit-logs', { action, from, to, page }],
    queryFn: () =>
      platformApi.listAuditLogs({
        action: action || undefined,
        from: from || undefined,
        to: to || undefined,
        page,
        per_page: 20,
      }),
  })

  const columns: Column<AuditLog>[] = [
    {
      key: 'action',
      header: 'Action',
      cell: (row) => <Badge variant="forest">{row.action}</Badge>,
    },
    {
      key: 'description',
      header: 'Description',
      cell: (row) => (
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">{row.description ?? 'Recorded event'}</p>
          {row.entity_type ? (
            <p className="font-mono text-[11px] text-muted">
              {row.entity_type} #{row.entity_id}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'user',
      header: 'Actor',
      hideBelow: 'md',
      cell: (row) => (
        <span className="text-sm text-ink">
          {row.user?.name ?? row.user_name ?? 'System'}
        </span>
      ),
    },
    {
      key: 'ip',
      header: 'IP address',
      hideBelow: 'lg',
      cell: (row) => <span className="font-mono text-xs text-muted">{row.ip_address ?? '—'}</span>,
    },
    {
      key: 'created_at',
      header: 'Timestamp',
      cell: (row) => <span className="text-xs text-muted">{formatDateTime(row.created_at)}</span>,
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Super Admin"
        title="Audit logs"
        description="Immutable security and operational log of administrative, billing, and impersonation actions."
      />

      <Card>
        <CardHeader>
          <SearchInput
            value={action}
            onChange={(value) => {
              setAction(value)
              setPage(1)
            }}
            placeholder="Filter by action (e.g. tenant.approved, auth.login)..."
            className="w-72"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value)
                setPage(1)
              }}
              className="w-40"
              aria-label="From date"
            />
            <span className="text-xs text-muted">to</span>
            <Input
              type="date"
              value={to}
              onChange={(event) => {
                setTo(event.target.value)
                setPage(1)
              }}
              className="w-40"
              aria-label="To date"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {query.isError ? (
            <ErrorState
              title="Could not load audit logs"
              description={normalizeApiError(query.error).message}
              onRetry={() => query.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={query.data?.data ?? []}
              loading={query.isLoading}
              rowKey={(row) => row.id}
              emptyIcon={<ShieldCheck />}
              emptyTitle="No audit entries found"
              emptyDescription="Adjust your action or date range filters to see matching records."
            />
          )}
        </CardContent>
        {query.data?.meta ? <Pagination page={page} meta={query.data.meta} onPageChange={setPage} /> : null}
      </Card>
    </div>
  )
}
