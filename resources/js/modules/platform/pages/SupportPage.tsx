import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LifeBuoy, Plus } from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  DataTable,
  ErrorState,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { timeAgo, titleCase } from '@/lib/utils'
import { platformApi } from '../api'
import type { SupportTicket, TicketReplyPayload, UpdateTicketPayload } from '../types'
import { BusinessCategorySelect } from '../components/BusinessCategorySelect'
import { FilterTabs } from '../components/primitives'
import { CreateTicketDialog } from '../components/CreateTicketDialog'
import { TicketDialog } from '../components/TicketDialog'

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
]

export default function SupportPage() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('all')
  const [priority, setPriority] = useState('all')
  const [businessType, setBusinessType] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null)

  const ticketsQuery = useQuery({
    queryKey: ['platform', 'support-tickets', { status, priority, businessType, search, page }],
    queryFn: () =>
      platformApi.listTickets({
        status: status === 'all' ? undefined : status,
        priority: priority === 'all' ? undefined : priority,
        business_type: businessType || undefined,
        search: search || undefined,
        page,
        per_page: 15,
      }),
  })

  const restaurantsQuery = useQuery({
    queryKey: ['platform', 'restaurants', 'options'],
    queryFn: () => platformApi.listRestaurants({ per_page: 100 }),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateTicketPayload }) =>
      platformApi.updateTicket(id, payload),
    onSuccess: (updated) => {
      toast.success('Ticket updated')
      setActiveTicket(updated)
      queryClient.invalidateQueries({ queryKey: ['platform', 'support-tickets'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const replyMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: TicketReplyPayload }) =>
      platformApi.replyToTicket(id, payload),
    onSuccess: (reply) => {
      toast.success('Reply sent')
      setActiveTicket((current) =>
        current ? { ...current, replies: [...(current.replies ?? []), reply] } : current,
      )
      queryClient.invalidateQueries({ queryKey: ['platform', 'support-tickets'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const columns: Column<SupportTicket>[] = [
    {
      key: 'subject',
      header: 'Ticket',
      cell: (row) => (
        <div className="min-w-0">
          <p className="font-medium text-ink">{row.subject}</p>
          <p className="text-xs text-muted">
            {row.reference ?? `#${row.id}`} · {row.restaurant_name ?? row.tenant?.name ?? 'General'}
          </p>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      cell: (row) => <StatusBadge status={row.priority} />,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'assignee',
      header: 'Assignee',
      hideBelow: 'md',
      cell: (row) => (
        <span className="text-sm text-muted">
          {row.assignee?.name ?? row.assignee_name ?? 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'created_at',
      header: 'Opened',
      hideBelow: 'lg',
      cell: (row) => <span className="text-xs text-muted">{timeAgo(row.created_at)}</span>,
    },
  ]

  const rows = ticketsQuery.data?.data ?? []
  const meta = ticketsQuery.data?.meta

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Super Admin"
        title="Support tickets"
        description="Manage business support requests, internal escalations, and priority queues."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New ticket
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <FilterTabs
            items={STATUS_TABS}
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
          />
          <div className="flex flex-wrap items-center gap-3">
            <BusinessCategorySelect
              value={businessType}
              onChange={(value) => {
                setBusinessType(value)
                setPage(1)
              }}
              className="w-44"
            />
            <Select
              value={priority}
              onChange={(event) => {
                setPriority(event.target.value)
                setPage(1)
              }}
              className="w-36"
              aria-label="Filter by priority"
            >
              <option value="all">All priorities</option>
              {(['low', 'medium', 'high', 'urgent'] as const).map((item) => (
                <option key={item} value={item}>
                  {titleCase(item)}
                </option>
              ))}
            </Select>
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value)
                setPage(1)
              }}
              placeholder="Search subject or business..."
              className="w-64"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {ticketsQuery.isError ? (
            <ErrorState
              title="Could not load support tickets"
              description={normalizeApiError(ticketsQuery.error).message}
              onRetry={() => ticketsQuery.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={rows}
              loading={ticketsQuery.isLoading}
              rowKey={(row) => row.id}
              onRowClick={setActiveTicket}
              emptyIcon={<LifeBuoy />}
              emptyTitle="No support tickets found"
              emptyDescription="New support enquiries from businesses will appear here."
            />
          )}
        </CardContent>
        {meta ? <Pagination page={page} meta={meta} onPageChange={setPage} /> : null}
      </Card>

      <CreateTicketDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        restaurants={restaurantsQuery.data?.data ?? []}
        restaurantsLoading={restaurantsQuery.isLoading}
      />

      <TicketDialog
        open={Boolean(activeTicket)}
        onOpenChange={(open) => {
          if (!open) setActiveTicket(null)
        }}
        ticket={activeTicket}
        assignees={[]}
        onUpdate={async (payload) => {
          if (!activeTicket) return
          await updateMutation.mutateAsync({ id: activeTicket.id, payload })
        }}
        onReply={async (payload) => {
          if (!activeTicket) return
          await replyMutation.mutateAsync({ id: activeTicket.id, payload })
        }}
      />
    </div>
  )
}
