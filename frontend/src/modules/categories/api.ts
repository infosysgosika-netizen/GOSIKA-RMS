import { deleteData, getPaginated, patchData, postData } from '@/lib/api/client'
import type { Category } from '@/types'
import type { CategoryListParams, CategoryPayload } from '@/modules/categories/types'

export const categoryKeys = {
  all: ['categories'] as const,
  list: (params?: CategoryListParams) => ['categories', 'list', params ?? {}] as const,
}

export const categoryApi = {
  list: (params?: CategoryListParams) => getPaginated<Category>('/categories', params),
  create: (payload: CategoryPayload) => postData<Category>('/categories', payload),
  update: (id: number, payload: Partial<CategoryPayload>) => patchData<Category>(`/categories/${id}`, payload),
  remove: (id: number) => deleteData(`/categories/${id}`),
}
