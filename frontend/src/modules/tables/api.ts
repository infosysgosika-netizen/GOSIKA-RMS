import { deleteData, getPaginated, patchData, postData } from '@/lib/api/client'
import type { TableStatus } from '@/types'
import type {
  DiningAreaPayload,
  DiningAreaRecord,
  TableListParams,
  TablePayload,
  TableRecord,
} from '@/modules/tables/types'

export const diningAreaKeys = {
  all: ['dining-areas'] as const,
  list: (params?: Record<string, unknown>) => ['dining-areas', 'list', params ?? {}] as const,
}

export const tableKeys = {
  all: ['tables'] as const,
  list: (params?: TableListParams) => ['tables', 'list', params ?? {}] as const,
}

export const diningAreaApi = {
  list: (params?: Record<string, unknown>) =>
    getPaginated<DiningAreaRecord>('/dining-areas', { per_page: 100, ...params }),
  create: (payload: DiningAreaPayload) => postData<DiningAreaRecord>('/dining-areas', payload),
  update: (id: number, payload: Partial<DiningAreaPayload>) =>
    patchData<DiningAreaRecord>(`/dining-areas/${id}`, payload),
  remove: (id: number) => deleteData(`/dining-areas/${id}`),
}

export const tableApi = {
  list: (params?: TableListParams) => getPaginated<TableRecord>('/tables', { per_page: 100, ...params }),
  create: (payload: TablePayload) => postData<TableRecord>('/tables', payload),
  update: (id: number, payload: Partial<TablePayload>) => patchData<TableRecord>(`/tables/${id}`, payload),
  remove: (id: number) => deleteData(`/tables/${id}`),
  setStatus: (id: number, status: TableStatus) => postData<TableRecord>(`/tables/${id}/status`, { status }),
}
