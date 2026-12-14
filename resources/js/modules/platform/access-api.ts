import { deleteData, getData, patchData, postData } from '@/lib/api/client'

export interface PlatformRole {
  id: number
  name: string
  slug: string
  description: string | null
  permissions: string[]
  users_count: number
}

export interface PlatformPermissionGroup {
  module: string
  permissions: Array<{ key: string; label: string }>
}

export interface PlatformAdminUser {
  id: number
  name: string
  email: string
  roles: Array<{ id: number; name: string; slug: string }>
  roles_configured: boolean
}

export interface PlatformRolePayload {
  name: string
  description: string
  permissions: string[]
}

export const platformAccessApi = {
  roles: () => getData<PlatformRole[]>('/platform/roles'),
  permissions: () => getData<PlatformPermissionGroup[]>('/platform/permissions'),
  users: () => getData<PlatformAdminUser[]>('/platform/users'),
  createRole: (payload: PlatformRolePayload) => postData<PlatformRole>('/platform/roles', payload),
  updateRole: (id: number, payload: PlatformRolePayload) =>
    patchData<PlatformRole>(`/platform/roles/${id}`, payload),
  deleteRole: (id: number) => deleteData<{ message: string }>(`/platform/roles/${id}`),
  updateUserRoles: (id: number, roles: number[]) =>
    patchData<PlatformAdminUser>(`/platform/users/${id}/roles`, { roles }),
  sendPasswordReset: (id: number) =>
    postData<{ email: string }>(`/platform/users/${id}/password-reset`),
}
