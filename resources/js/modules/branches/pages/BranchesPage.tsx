import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Edit2, ExternalLink, MapPin, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge, Button, Card, CardContent, ConfirmDialog, DataTable, ErrorState, PageHeader, SearchInput, StatCard, StatusBadge, type Column } from '@/components/ui'
import { useAuthStore } from '@/stores/auth-store'
import { PERMISSIONS } from '@/lib/permissions'
import { formatDate } from '@/lib/utils'
import { normalizeApiError } from '@/lib/api/client'
import type { Branch } from '@/types'
import { branchesApi } from '../api'
import { BranchFormDialog } from '../components/BranchFormDialog'

export default function BranchesPage() {
  const queryClient = useQueryClient()
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.BRANCH_MANAGE))
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Branch | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [deleting, setDeleting] = useState<Branch | null>(null)

  const query = useQuery({
    queryKey: ['branches', { search, page }],
    queryFn: () => branchesApi.list({ search: search || undefined, page, per_page: 15 }),
  })

  const branches = query.data?.data ?? []
  const stats = useMemo(() => {
    const total = query.data?.meta?.total ?? branches.length
    const active = branches.filter((b) => b.is_active).length
    const inactive = branches.filter((b) => !b.is_active).length
    return { total, active, inactive }
  }, [branches, query.data?.meta?.total])

  const deleteMutation = useMutation({
    mutationFn: (id: number) => branchesApi.remove(id),
    onSuccess: () => {
      toast.success('Branch removed')
      queryClient.invalidateQueries({ queryKey: ['branches'] })
      setDeleting(null)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const columns: Column<Branch>[] = [
    {
      key: 'name',
      header: 'Branch',
      cell: (row) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="font-medium text-ink">{row.name}</span>
            <Badge variant="neutral">{row.code}</Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted">{row.city || row.address || 'No location details'}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      cell: (row) => (
        <div className="text-sm text-muted">
          <div>{row.phone || '—'}</div>
          <div className="text-xs">{row.email || ''}</div>
        </div>
      ),
      hideBelow: 'md',
    },
    {
      key: 'manager',
      header: 'Manager',
      cell: (row) => row.manager_name || '—',
      hideBelow: 'lg',
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.is_active ? 'active' : 'inactive'} />,
    },
    {
      key: 'created',
      header: 'Created',
      cell: (row) => <span className="text-muted">{formatDate(row.created_at)}</span>,
      hideBelow: 'lg',
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Link
            to={`/app/reports?report=branches&branch_id=${row.id}`}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted hover:bg-canvas hover:text-forest"
            title="View branch performance"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Performance
          </Link>
          {canManage ? (
            <>
              <Button variant="ghost" size="icon-sm" onClick={() => setEditing(row)} aria-label="Edit branch">
                <Edit2 className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon-sm" className="text-danger hover:bg-red-50 hover:text-danger" onClick={() => setDeleting(row)} aria-label="Remove branch">
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          ) : null}
        </div>
      ),
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Branches"
        description="Manage restaurant locations, contact details, and branch availability."
        actions={canManage ? <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Add branch</Button> : undefined}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total branches" value={stats.total} icon={<Building2 />} />
        <StatCard label="Active branches" value={stats.active} icon={<MapPin />} />
        <StatCard label="Inactive branches" value={stats.inactive} icon={<Building2 />} />
      </div>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Search branches..." containerClassName="w-full sm:max-w-xs" />
            <p className="text-xs text-muted">{query.data?.meta?.total ?? 0} branches</p>
          </div>

          {query.isError ? (
            <ErrorState title="Could not load branches" description={normalizeApiError(query.error).message} onRetry={() => query.refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={branches}
              loading={query.isLoading}
              rowKey={(row) => row.id}
              emptyTitle="No branches found"
              emptyDescription={search ? 'Try adjusting your search.' : 'Add your first branch to start managing locations.'}
              emptyAction={canManage && !search ? <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Add branch</Button> : undefined}
            />
          )}
        </CardContent>
      </Card>

      <BranchFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      <BranchFormDialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)} branch={editing} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Remove branch"
        description={deleting ? `Remove ${deleting.name}? This action deactivates/removes the branch based on server rules.` : undefined}
        confirmLabel="Remove branch"
        loading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
      />
    </div>
  )
}
