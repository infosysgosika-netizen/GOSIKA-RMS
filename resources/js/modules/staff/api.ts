import { deleteData, getData, getPaginated, patchData, postData } from '@/lib/api/client'
import type { Role, StaffMember } from '@/types'
import type {
  PermissionGroup,
  RoleFormValues,
  StaffInviteResponse,
  StaffInviteValues,
  StaffListParams,
  StaffUpdateValues,
} from './types'

export const staffApi = {
  list: (params?: StaffListParams) => getPaginated<StaffMember>('/staff', params),
  invite: (payload: StaffInviteValues) => postData<StaffInviteResponse>('/staff', payload),
  update: (id: number, payload: Partial<StaffUpdateValues>) => patchData<StaffMember>(`/staff/${id}`, payload),
  sendPasswordReset: (id: number) => postData<{ email: string }>(`/staff/${id}/password-reset`),
  deactivate: (id: number) => deleteData<void>(`/staff/${id}`),
}

export const rolesApi = {
  list: () => getData<Role[]>('/roles'),
  permissions: () => getData<PermissionGroup[] | Record<string, string[]>>('/permissions'),
  create: (payload: RoleFormValues) => postData<Role>('/roles', payload),
  update: (id: number, payload: Partial<RoleFormValues>) => patchData<Role>(`/roles/${id}`, payload),
  remove: (id: number) => deleteData<void>(`/roles/${id}`),
}
