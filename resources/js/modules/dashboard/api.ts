import { getData } from '@/lib/api/client'
import type { DashboardFilters, DashboardResponse } from './types'

export const dashboardApi = {
  get: (filters: DashboardFilters) =>
    getData<DashboardResponse>('/dashboard', {
      from: filters.from,
      to: filters.to,
      branch_id: filters.branch_id && filters.branch_id !== 'all' ? filters.branch_id : undefined,
    }),
}
