import type { StaffMember, Role } from '@/types'

export interface StaffListParams {
  search?: string
  role?: string
  branch_id?: number
  page?: number
  per_page?: number
}

export interface StaffInviteValues {
  name: string
  email: string
  phone: string
  avatar_url: string
  roles: string[]
  branches: number[]
}

export interface StaffUpdateValues {
  name: string
  email: string
  phone: string
  avatar_url: string
  roles: string[]
  branches: number[]
  is_active: boolean
}

export interface RoleFormValues {
  name: string
  slug: string
  description: string
  permissions: string[]
}

export interface PermissionGroup {
  module: string
  permissions: Array<{ key: string; label: string; description?: string }>
}

export interface StaffInviteResponse extends StaffMember {
  temporary_password?: string
  password?: string
}

export type { StaffMember, Role }
