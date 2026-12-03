import type { DashboardData } from '@/types'

export interface DashboardFilters {
  from: string
  to: string
  branch_id?: number | 'all'
}

export type DashboardPreset = 'today' | 'yesterday' | 'week' | 'month' | 'custom'

export interface DashboardResponse extends DashboardData {}
