import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Plus, Save, ShieldCheck, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { PLATFORM_PERMISSIONS } from '@/lib/permissions'
import { useAuthStore } from '@/stores/auth-store'
import {
  platformAccessApi,
  type PlatformAdminUser,
  type PlatformPermissionGroup,
  type PlatformRole,
} from '../access-api'

const EMPTY_ROLES: PlatformRole[] = []
const EMPTY_PERMISSION_GROUPS: PlatformPermissionGroup[] = []
const EMPTY_USERS: PlatformAdminUser[] = []

interface PermissionPickerProps {
  groups: PlatformPermissionGroup[]
  value: string[]
  disabled?: boolean
  onChange: (permissions: string[]) => void
}

function PermissionPicker({ groups, value, disabled = false, onChange }: PermissionPickerProps) {
  const toggle = (key: string) => {
    onChange(value.includes(key) ? value.filter((permission) => permission !== key) : [...value, key])
  }

  return (
    <div className="space-y-3">
      {groups.map((group) => {
        const keys = group.permissions.map((permission) => permission.key)
        const allChecked = keys.length > 0 && keys.every((key) => value.includes(key))

        return (
          <section key={group.module} className="rounded-lg border border-line">
            <div className="flex items-center justify-between gap-3 border-b border-line bg-canvas px-3 py-2">
              <span className="text-sm font-semibold text-ink">{group.module}</span>
              <label className="inline-flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#C91D24]"
                  checked={allChecked}
                  disabled={disabled}
                  onChange={() =>
                    onChange(allChecked ? value.filter((key) => !keys.includes(key)) : [...new Set([...value, ...keys])])
                  }
                />
                All
              </label>
            </div>
            <div className="grid gap-1 p-2 sm:grid-cols-2">
              {group.permissions.map((permission) => (
                <label key={permission.key} className="flex items-start gap-2 rounded-md p-2 hover:bg-canvas">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-[#C91D24]"
                    checked={value.includes(permission.key)}
                    disabled={disabled}
                    onChange={() => toggle(permission.key)}
                  />
                  <span className="text-sm text-ink">{permission.label}</span>
                </label>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

export default function PlatformAccessPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((state) => state.user)
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManageRoles = hasPermission(PLATFORM_PERMISSIONS.ROLES_MANAGE)
  const canManageUsers = hasPermission(PLATFORM_PERMISSIONS.USERS_MANAGE)
  const canViewUsers = hasPermission(PLATFORM_PERMISSIONS.USERS_VIEW)
  const rolesQuery = useQuery({ queryKey: ['platform', 'access', 'roles'], queryFn: platformAccessApi.roles })
  const permissionsQuery = useQuery({
    queryKey: ['platform', 'access', 'permissions'],
    queryFn: platformAccessApi.permissions,
  })
  const usersQuery = useQuery({
    queryKey: ['platform', 'access', 'users'],
    queryFn: platformAccessApi.users,
    enabled: canViewUsers,
  })

  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null)
  const [draftRoleId, setDraftRoleId] = useState<number | null>(null)
  const [draftName, setDraftName] = useState('')
  const [draftDescription, setDraftDescription] = useState('')
  const [draftPermissions, setDraftPermissions] = useState<string[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [newPermissions, setNewPermissions] = useState<string[]>([])
  const [deleteTarget, setDeleteTarget] = useState<PlatformRole | null>(null)
  const [passwordResetTarget, setPasswordResetTarget] = useState<PlatformAdminUser | null>(null)
  const [userRoleDrafts, setUserRoleDrafts] = useState<Record<number, number[]>>({})

  const roles = rolesQuery.data ?? EMPTY_ROLES
  const groups = permissionsQuery.data ?? EMPTY_PERMISSION_GROUPS
  const platformUsers = usersQuery.data ?? EMPTY_USERS
  const selectedRole = roles.find((role) => role.id === selectedRoleId) ?? roles[0] ?? null
  const roleIds = new Set(roles.map((role) => role.id))
  const activeName = selectedRole && draftRoleId === selectedRole.id ? draftName : selectedRole?.name ?? ''
  const activeDescription =
    selectedRole && draftRoleId === selectedRole.id
      ? draftDescription
      : selectedRole?.description ?? ''
  const activePermissions =
    selectedRole && draftRoleId === selectedRole.id
      ? draftPermissions
      : selectedRole?.permissions ?? []

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['platform', 'access'] })
    queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
  }

  const createMutation = useMutation({
    mutationFn: platformAccessApi.createRole,
    onSuccess: (role) => {
      toast.success(`${role.name} role created`)
      setCreateOpen(false)
      setNewName('')
      setNewDescription('')
      setNewPermissions([])
      setSelectedRoleId(role.id)
      refresh()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!selectedRole) throw new Error('Select a role first')
      return platformAccessApi.updateRole(selectedRole.id, {
        name: activeName,
        description: activeDescription,
        permissions: activePermissions,
      })
    },
    onSuccess: (role) => {
      toast.success(`${role.name} role updated`)
      refresh()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => platformAccessApi.deleteRole(id),
    onSuccess: () => {
      toast.success('Platform role deleted')
      setDeleteTarget(null)
      setSelectedRoleId(null)
      refresh()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const updateUserMutation = useMutation({
    mutationFn: ({ id, roles: assignedRoles }: { id: number; roles: number[] }) =>
      platformAccessApi.updateUserRoles(id, assignedRoles),
    onSuccess: (updatedUser) => {
      toast.success(`Roles updated for ${updatedUser.name}`)
      refresh()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const passwordResetMutation = useMutation({
    mutationFn: (id: number) => platformAccessApi.sendPasswordReset(id),
    onSuccess: ({ email }) => {
      toast.success(`Password reset link sent to ${email}`)
      setPasswordResetTarget(null)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const dirty =
    !!selectedRole &&
    (activeName !== selectedRole.name ||
      activeDescription !== (selectedRole.description ?? '') ||
      JSON.stringify([...activePermissions].sort()) !== JSON.stringify([...selectedRole.permissions].sort()))

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Super Admin"
        title="Users & roles"
        description="Create platform roles and assign controlled access to Super Admin accounts."
        actions={
          canManageRoles ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Create role
            </Button>
          ) : undefined
        }
      />

      {rolesQuery.isError || permissionsQuery.isError || usersQuery.isError ? (
        <ErrorState
          title="Could not load platform access"
          description={normalizeApiError(rolesQuery.error || permissionsQuery.error || usersQuery.error).message}
          onRetry={() => {
            void rolesQuery.refetch()
            void permissionsQuery.refetch()
            void usersQuery.refetch()
          }}
        />
      ) : (
        <Tabs defaultValue="roles" className="space-y-4">
          <TabsList>
            <TabsTrigger value="roles"><ShieldCheck className="h-4 w-4" /> Roles</TabsTrigger>
            {canViewUsers ? <TabsTrigger value="users"><Users className="h-4 w-4" /> Super Admin users</TabsTrigger> : null}
          </TabsList>

          <TabsContent value="roles">
            {rolesQuery.isLoading || permissionsQuery.isLoading ? (
              <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
                <Skeleton className="h-80" />
                <Skeleton className="h-80" />
              </div>
            ) : roles.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<ShieldCheck />}
                  title="No custom platform roles"
                  description="Create a role with specific platform permissions, then assign it to a Super Admin user."
                  action={canManageRoles ? <Button onClick={() => setCreateOpen(true)}>Create role</Button> : undefined}
                />
              </Card>
            ) : (
              <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
                <Card>
                  <CardHeader><CardTitle>Platform roles</CardTitle></CardHeader>
                  <CardContent className="space-y-1 p-3">
                    {roles.map((role) => (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => {
                          setSelectedRoleId(role.id)
                          setDraftRoleId(null)
                        }}
                        className={`w-full rounded-lg border px-3 py-3 text-left ${selectedRole?.id === role.id ? 'border-forest/30 bg-soft' : 'border-transparent hover:bg-canvas'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-ink">{role.name}</span>
                          <Badge variant="soft">Custom</Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          {role.users_count} users · {role.permissions.length} permissions
                        </p>
                      </button>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="min-w-0">
                      <CardTitle>{selectedRole?.name ?? 'Role permissions'}</CardTitle>
                      <CardDescription>{selectedRole?.slug}</CardDescription>
                    </div>
                    <div className="flex gap-2">
                      {selectedRole && canManageRoles ? (
                        <Button
                          variant="danger-soft"
                          size="sm"
                          disabled={selectedRole.users_count > 0}
                          onClick={() => setDeleteTarget(selectedRole)}
                        >
                          <Trash2 className="h-4 w-4" /> Delete
                        </Button>
                      ) : null}
                      {selectedRole && canManageRoles ? (
                        <Button
                          size="sm"
                          loading={updateMutation.isPending}
                          disabled={!dirty || !draftName.trim() || draftPermissions.length === 0}
                          onClick={() => updateMutation.mutate()}
                        >
                          <Save className="h-4 w-4" /> Save
                        </Button>
                      ) : null}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {selectedRole ? (
                      <>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <FormField label="Role name">
                            <Input
                              value={activeName}
                              onChange={(event) => {
                                setDraftRoleId(selectedRole.id)
                                setDraftName(event.target.value)
                              }}
                              disabled={!canManageRoles}
                            />
                          </FormField>
                          <FormField label="Description">
                            <Textarea
                              value={activeDescription}
                              onChange={(event) => {
                                setDraftRoleId(selectedRole.id)
                                setDraftDescription(event.target.value)
                              }}
                              rows={2}
                              disabled={!canManageRoles}
                            />
                          </FormField>
                        </div>
                        <PermissionPicker
                          groups={groups}
                          value={activePermissions}
                          disabled={!canManageRoles}
                          onChange={(permissions) => {
                            setDraftRoleId(selectedRole.id)
                            setDraftPermissions(permissions)
                          }}
                        />
                      </>
                    ) : (
                      <EmptyState title="Select a role" description="Choose a role to review or edit its permissions." />
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>

          {canViewUsers ? <TabsContent value="users">
            <div className="grid gap-4 md:grid-cols-2">
              {platformUsers.map((platformUser) => {
                const selectedIds =
                  userRoleDrafts[platformUser.id] ?? platformUser.roles.map((role) => role.id)
                const changed =
                  JSON.stringify([...selectedIds].sort()) !==
                  JSON.stringify(platformUser.roles.map((role) => role.id).sort())
                const isSelf = platformUser.id === user?.id

                return (
                  <Card key={platformUser.id}>
                    <CardHeader>
                      <div className="min-w-0">
                        <CardTitle>{platformUser.name}</CardTitle>
                        <CardDescription className="break-all">{platformUser.email}</CardDescription>
                      </div>
                      {platformUser.roles_configured ? (
                        <Badge variant="soft">Role restricted</Badge>
                      ) : (
                        <Badge variant="neutral">Full access</Badge>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {roles.length === 0 ? (
                        <p className="text-sm text-muted">Create a role before assigning platform access.</p>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {roles.map((role) => (
                            <label key={role.id} className="flex items-center gap-2 rounded-lg border border-line p-2 text-sm text-ink">
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-[#C91D24]"
                                checked={selectedIds.includes(role.id)}
                                disabled={!canManageUsers || isSelf}
                                onChange={() =>
                                  setUserRoleDrafts((drafts) => ({
                                    ...drafts,
                                    [platformUser.id]: selectedIds.includes(role.id)
                                      ? selectedIds.filter((id) => id !== role.id)
                                      : [...selectedIds, role.id],
                                  }))
                                }
                              />
                              <span>{role.name}</span>
                            </label>
                          ))}
                        </div>
                      )}
                      {isSelf ? (
                        <p className="text-xs text-muted">Ask another Super Admin to change your own access.</p>
                      ) : null}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                        <p className="text-xs text-muted">
                          {platformUser.roles_configured
                            ? platformUser.roles.map((role) => role.name).join(', ') || 'No assigned roles'
                            : 'Legacy unrestricted administrator'}
                        </p>
                        {canManageUsers ? (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={isSelf}
                              onClick={() => setPasswordResetTarget(platformUser)}
                            >
                              <KeyRound className="h-4 w-4" /> Send reset link
                            </Button>
                            <Button
                              size="sm"
                              disabled={!changed || !selectedIds.length || isSelf || selectedIds.some((id) => !roleIds.has(id))}
                              loading={updateUserMutation.isPending && updateUserMutation.variables?.id === platformUser.id}
                              onClick={() => updateUserMutation.mutate({ id: platformUser.id, roles: selectedIds })}
                            >
                              <Save className="h-4 w-4" /> Save assignment
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
              {platformUsers.length === 0 ? (
                <Card className="md:col-span-2">
                  <EmptyState icon={<Users />} title="No platform users" description="No Super Admin accounts were found." />
                </Card>
              ) : null}
            </div>
          </TabsContent> : null}
        </Tabs>
      )}

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open)
          if (!open) {
            setNewName('')
            setNewDescription('')
            setNewPermissions([])
          }
        }}
      >
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Create platform role</DialogTitle>
            <DialogDescription>Choose a clear name and grant only the platform permissions this role needs.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <FormField label="Role name" required>
              <Input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="e.g. Billing Manager" />
            </FormField>
            <FormField label="Description">
              <Textarea value={newDescription} onChange={(event) => setNewDescription(event.target.value)} rows={2} />
            </FormField>
            <div className="max-h-[45vh] overflow-y-auto pr-1">
              <PermissionPicker groups={groups} value={newPermissions} onChange={setNewPermissions} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)} disabled={createMutation.isPending}>
              Cancel
            </Button>
            <Button
              loading={createMutation.isPending}
              disabled={!newName.trim() || newPermissions.length === 0}
              onClick={() =>
                createMutation.mutate({
                  name: newName.trim(),
                  description: newDescription.trim(),
                  permissions: newPermissions,
                })
              }
            >
              <KeyRound className="h-4 w-4" /> Create role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete platform role?"
        description={
          deleteTarget
            ? deleteTarget.users_count > 0
              ? 'Reassign all users before deleting this role.'
              : `Delete ${deleteTarget.name}? This action cannot be undone.`
            : undefined
        }
        confirmLabel="Delete role"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
      <ConfirmDialog
        open={!!passwordResetTarget}
        onOpenChange={(open) => !open && setPasswordResetTarget(null)}
        title="Send password reset link?"
        description={
          passwordResetTarget
            ? `A secure reset link will be emailed to ${passwordResetTarget.email}.`
            : undefined
        }
        confirmLabel="Send reset link"
        loading={passwordResetMutation.isPending}
        onConfirm={() => passwordResetTarget && passwordResetMutation.mutate(passwordResetTarget.id)}
      />
    </div>
  )
}
