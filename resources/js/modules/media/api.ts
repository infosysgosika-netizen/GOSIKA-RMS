import { api } from '@/lib/api/client'
import type { ApiEnvelope } from '@/types'

export type MediaFolder = 'products' | 'categories' | 'logos' | 'avatars'

export interface UploadedMedia {
  path: string
  url: string
}

export async function uploadImage(
  file: File,
  folder: MediaFolder,
  category?: string,
  endpoint = '/uploads',
): Promise<UploadedMedia> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('folder', folder)
  if (category) formData.append('category', category)

  const response = await api.post<ApiEnvelope<UploadedMedia>>(endpoint, formData)

  return response.data.data
}
