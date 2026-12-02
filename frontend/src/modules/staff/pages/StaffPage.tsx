import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Edit2, Plus, Shield, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, Badge, Button, Card, CardContent, ConfirmDialog, DataTable, ErrorState, PageHeader, SearchInput, Select, StatusBadge, type Column } from '@/components/ui'
import { useAuthStore } from '@/stores/auth-store'
import { PERMISSIONS } from '@/lib/permissions'
import { formatDateTime } from '@/lib/utils'
import { normalizeApiError } from '@/lib/api/client'
import type { StaffMember } from '@/types'
import { branchesApi } from '@/modules/branches/api'
import { rolesApi, staffApi } from '../api'
import { StaffInviteDialog } from '../components/StaffInviteDialog'
import { StaffEditDialog } from '../components/StaffEditDialog'

export default function StaffPage() {
  const queryClient = useQueryClient()
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.STAFF_MANAGE))
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [branchId, setBranchId] = useState('')
  const [page, setPage] = useState(1)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [editing, setEditing] = useState<StaffMember | null>(null)
  const [deactivating, setDeactivating] = useState<StaffMember | null>(null)

  const rolesQuery = useQuery({ queryKey: ['roles'], queryFn: rolesApi.list })
  const branchesQuery = useQuery({ queryKey: ['branches', 'all'], queryFn: () => branchesApi.list({ per_page: 100 }) })
  const staffQuery = useQuery({
    queryKey: ['staff', { search, role, branchId, page }],
    queryFn: () => staffApi.list({ search: search || undefined, role: role || undefined, branch_id: branchId ? Number(branchId) : undefined, page, per_page: 15 }),
  })

  const deactivateMutation = useMutation({
    mutationFn: (id: number) => staffApi.deactivate(id),
    onSuccess: () => {
      toast.success('Staff member deactivated')
      queryClient.invalidateQueries({ queryKey: ['staff'] })
      setDeactivating(null)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const rows = staffQuery.data?.data ?? []
  const columns: Column<StaffMember>[] = useMemo(() => [
    {
      key: 'name',
      header: 'Staff member',
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={row.name} src={row.avatar_url} />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{row.name}</p>
            <p className="truncate text-xs text-muted">{row.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'roles',
      header: 'Roles',
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.roles?.length ? row.roles.map((r) => <Badge key={r} variant="soft">{r}</Badge>) : <span className="text-muted">—</span>}
        </div>
      ),
    },
    {
      key: 'branches',
      header: 'Branches',
      cell: (row) => <span className="text-sm text-muted">{row.branches?.map((b) => b.name).join(', ') || '—'}</span>,
      hideBelow: 'lg',
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.is_active ? 'active' : 'inactive'} />,
    },
    {
      key: 'last_login',
      header: 'Last login',
      cell: (row) => <span className="text-muted">{row.last_login_at ? formatDateTime(row.last_login_at) : 'Never'}</span>,
      hideBelow: 'md',
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => canManage ? (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="icon-sm" onClick={() => setEditing(row)} aria-label="Edit staff"><Edit2 className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon-sm" className="text-danger hover:bg-red-50 hover:text-danger" onClick={() => setDeactivating(row)} aria-label="Deactivate staff"><UserX className="h-4 w-4" /></Button>
        </div>
      ) : null,
    },
  ], [canManage])

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Staff"
        description="Manage staff accounts, role assignments, and branch access."
        actions={
          <div className="flex gap-2">
            <Link to="/app/staff/roles"><Button variant="secondary"><Shield className="h-4 w-4" /> Roles & permissions</Button></Link>
            {canManage ? <Button onClick={() => setInviteOpen(true)}><Plus className="h-4 w-4" /> Invite staff</Button> : null}
          </div>
        }
      />

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-3 md:grid-cols-[1fr_180px_220px]">
            <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Search by name or email..." />
            <Select value={role} onChange={(e) => { setRole(e.target.value); setPage(1) }}>
              <option value="">All roles</option>
              {(rolesQuery.data ?? []).map((r) => <option key={r.id} value={r.slug}>{r.name}</option>)}
            </Select>
            <Select value={branchId} onChange={(e) => { setBranchId(e.target.value); setPage(1) }}>
              <option value="">All branches</option>
              {(branchesQuery.data?.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </div>

          {staffQuery.isError ? (
            <ErrorState title="Could not load staff" description={normalizeApiError(staffQuery.error).message} onRetry={() => staffQuery.refetch()} />
          ) : (
            <DataTable
              columns={columns}
              data={rows}
              loading={staffQuery.isLoading}
              rowKey={(row) => row.id}
              emptyTitle="No staff members found"
              emptyDescription={search || role || branchId ? 'Try adjusting filters.' : 'Invite your team to start managing operations.'}
              emptyAction={canManage && !search && !role && !branchId ? <Button onClick={() => setInviteOpen(true)}><Plus className="h-4 w-4" /> Invite staff</Button> : undefined}
            />
          )}
        </CardContent>
      </Card>

      <StaffInviteDialog open={inviteOpen} onOpenChange={setInviteOpen} />
      <StaffEditDialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)} staff={editing} />
      <ConfirmDialog
        open={!!deactivating}
        onOpenChange={(open) => !open && setDeactivating(null)}
        title="Deactivate staff member"
        description={deactivating ? `Deactivate ${deactivating.name}? They will lose access until reactivated.` : undefined}
        confirmLabel="Deactivate"
        loading={deactivateMutation.isPending}
        onConfirm={() => deactivating && deactivateMutation.mutate(deactivating.id)}
      />
    </div>
  )
}
