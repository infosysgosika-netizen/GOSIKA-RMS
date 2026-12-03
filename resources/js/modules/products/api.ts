import { deleteData, getData, getPaginated, patchData, postData } from '@/lib/api/client'
import type { Product } from '@/types'
import type { ProductListParams, ProductPayload } from '@/modules/products/types'

export const productKeys = {
  all: ['products'] as const,
  list: (params?: ProductListParams) => ['products', 'list', params ?? {}] as const,
  detail: (id: number) => ['products', 'detail', id] as const,
}

export const productApi = {
  list: (params?: ProductListParams) => getPaginated<Product>('/products', params),
  get: (id: number) => getData<Product>(`/products/${id}`),
  create: (payload: ProductPayload) => postData<Product>('/products', payload),
  update: (id: number, payload: ProductPayload) => patchData<Product>(`/products/${id}`, payload),
  remove: (id: number) => deleteData(`/products/${id}`),
}
