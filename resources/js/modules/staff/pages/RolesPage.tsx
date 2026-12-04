import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Save, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, ConfirmDialog, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui'
import { useAuthStore } from '@/stores/auth-store'
import { PERMISSIONS } from '@/lib/permissions'
import { normalizeApiError } from '@/lib/api/client'
import { titleCase } from '@/lib/utils'
import type { Role } from '@/types'
import { rolesApi } from '../api'
import type { PermissionGroup } from '../types'
import { RoleFormDialog } from '../components/RoleFormDialog'

function normalizePermissionGroups(data: PermissionGroup[] | Record<string, string[]> | undefined): PermissionGroup[] {
  if (!data) return []
  if (Array.isArray(data)) return data
  return Object.entries(data).map(([module, permissions]) => ({
    module,
    permissions: permissions.map((key) => ({ key, label: titleCase(key.split('.').slice(1).join(' ') || key) })),
  }))
}

export default function RolesPage() {
  const queryClient = useQueryClient()
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.ROLES_MANAGE))
  const rolesQuery = useQuery({ queryKey: ['roles'], queryFn: rolesApi.list })
  const permsQuery = useQuery({ queryKey: ['permissions'], queryFn: rolesApi.permissions })
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [draftPermissions, setDraftPermissions] = useState<string[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [deleteRole, setDeleteRole] = useState<Role | null>(null)

  const roles = rolesQuery.data ?? []
  const groups = useMemo(() => normalizePermissionGroups(permsQuery.data), [permsQuery.data])
  const selectedRole = roles.find((r) => r.id === selectedId) ?? roles[0] ?? null

  useEffect(() => {
    if (!selectedId && roles[0]) setSelectedId(roles[0].id)
  }, [roles, selectedId])

  useEffect(() => {
    if (selectedRole) setDraftPermissions(selectedRole.permissions ?? [])
  }, [selectedRole?.id])

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!selectedRole) throw new Error('No role selected')
      return rolesApi.update(selectedRole.id, { permissions: draftPermissions })
    },
    onSuccess: () => {
      toast.success('Role permissions updated')
      queryClient.invalidateQueries({ queryKey: ['roles'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => rolesApi.remove(id),
    onSuccess: () => {
      toast.success('Role deleted')
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      setDeleteRole(null)
      setSelectedId(null)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const togglePermission = (key: string) => {
    setDraftPermissions((prev) => prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key])
  }

  const toggleGroup = (group: PermissionGroup, checked: boolean) => {
    const keys = group.permissions.map((p) => p.key)
    setDraftPermissions((prev) => {
      const without = prev.filter((p) => !keys.includes(p))
      return checked ? [...without, ...keys] : without
    })
  }

  const dirty = !!selectedRole && JSON.stringify([...draftPermissions].sort()) !== JSON.stringify([...(selectedRole.permissions ?? [])].sort())

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Roles & Permissions"
        description="Control what staff can access across the restaurant workspace."
        actions={canManage ? <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Create role</Button> : undefined}
      />

      {(rolesQuery.isError || permsQuery.isError) ? (
        <ErrorState title="Could not load roles" description={normalizeApiError(rolesQuery.error || permsQuery.error).message} onRetry={() => { rolesQuery.refetch(); permsQuery.refetch() }} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
          <Card>
            <CardHeader><div><CardTitle>Roles</CardTitle></div></CardHeader>
            <CardContent className="p-3">
              {rolesQuery.isLoading ? (
                <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
              ) : roles.length === 0 ? (
                <EmptyState title="No roles" description="Create a role to manage permissions." />
              ) : (
                <div className="space-y-1">
                  {roles.map((role) => (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => setSelectedId(role.id)}
                      className={`w-full rounded-lg border px-3 py-3 text-left transition-colors ${selectedRole?.id === role.id ? 'border-forest/30 bg-soft' : 'border-transparent hover:bg-canvas'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-ink">{role.name}</span>
                        {role.is_system ? <Badge variant="neutral">System</Badge> : <Badge variant="soft">Custom</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-muted">{role.users_count ?? 0} users · {(role.permissions ?? []).length} permissions</p>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>{selectedRole?.name ?? 'Permissions'}</CardTitle>
                <p className="mt-0.5 text-xs text-muted">{selectedRole?.description || 'Select a role to manage its permissions.'}</p>
              </div>
              {selectedRole ? (
                <div className="flex items-center gap-2">
                  {!selectedRole.is_system && canManage ? (
                    <Button variant="danger-soft" size="sm" onClick={() => setDeleteRole(selectedRole)}><Trash2 className="h-4 w-4" /> Delete</Button>
                  ) : null}
                  {canManage ? <Button size="sm" onClick={() => saveMutation.mutate()} loading={saveMutation.isPending} disabled={!dirty}><Save className="h-4 w-4" /> Save</Button> : null}
                </div>
              ) : null}
            </CardHeader>
            <CardContent>
              {!selectedRole ? (
                <EmptyState icon={<ShieldCheck />} title="Select a role" description="Choose a role from the list to view and edit permissions." />
              ) : permsQuery.isLoading ? (
                <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}</div>
              ) : (
                <div className="space-y-4">
                  {selectedRole.is_system ? <div className="rounded-lg border border-line bg-[#FBFCFA] px-3 py-2 text-xs text-muted">System roles are protected from deletion. Permissions can still be reviewed.</div> : null}
                  {groups.map((group) => {
                    const keys = group.permissions.map((p) => p.key)
                    const allChecked = keys.length > 0 && keys.every((k) => draftPermissions.includes(k))
                    return (
                      <div key={group.module} className="rounded-xl border border-line">
                        <div className="flex items-center justify-between gap-3 border-b border-line bg-[#FAFBF8] px-4 py-3">
                          <div>
                            <p className="text-sm font-semibold text-ink">{titleCase(group.module)}</p>
                            <p className="text-xs text-muted">{keys.filter((k) => draftPermissions.includes(k)).length} / {keys.length} enabled</p>
                          </div>
                          {canManage ? (
                            <label className="inline-flex items-center gap-2 text-xs text-muted">
                              <input type="checkbox" className="h-4 w-4 accent-[#C91D24]" checked={allChecked} onChange={(e) => toggleGroup(group, e.target.checked)} disabled={selectedRole.is_system && !canManage} />
                              All
                            </label>
                          ) : null}
                        </div>
                        <div className="grid gap-2 p-4 sm:grid-cols-2">
                          {group.permissions.map((permission) => (
                            <label key={permission.key} className="flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-canvas">
                              <input
                                type="checkbox"
                                className="mt-0.5 h-4 w-4 accent-[#C91D24]"
                                checked={draftPermissions.includes(permission.key)}
                                onChange={() => togglePermission(permission.key)}
                                disabled={!canManage}
                              />
                              <span>
                                <span className="block text-sm text-ink">{permission.label || titleCase(permission.key)}</span>
                                {permission.description ? <span className="block text-xs text-muted">{permission.description}</span> : null}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <RoleFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      <ConfirmDialog
        open={!!deleteRole}
        onOpenChange={(open) => !open && setDeleteRole(null)}
        title="Delete role"
        description={deleteRole ? `Delete ${deleteRole.name}? This cannot be undone.` : undefined}
        confirmLabel="Delete role"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteRole && deleteMutation.mutate(deleteRole.id)}
      />
    </div>
  )
}
