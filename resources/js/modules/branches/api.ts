import { deleteData, getPaginated, patchData, postData } from '@/lib/api/client'
import type { Branch } from '@/types'
import type { BranchFormValues, BranchListParams } from './types'

export const branchesApi = {
  list: (params?: BranchListParams) => getPaginated<Branch>('/branches', params),
  create: (payload: BranchFormValues) => postData<Branch>('/branches', payload),
  update: (id: number, payload: Partial<BranchFormValues>) => patchData<Branch>(`/branches/${id}`, payload),
  remove: (id: number) => deleteData<void>(`/branches/${id}`),
}
