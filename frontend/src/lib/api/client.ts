import axios, { AxiosError } from 'axios'
import { useAuthStore } from '@/stores/auth-store'
import type { ApiEnvelope } from '@/types'

export const API_BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1'

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  timeout: 30_000,
})

api.interceptors.request.use((config) => {
  const { token, activeBranchId } = useAuthStore.getState()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  if (activeBranchId) {
    config.headers['X-Branch-Id'] = String(activeBranchId)
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiEnvelope<unknown>>) => {
    if (error.response?.status === 401) {
      const { token, logout } = useAuthStore.getState()
      if (token) {
        logout()
        if (!window.location.pathname.startsWith('/login')) {
          window.location.assign('/login')
        }
      }
    }
    return Promise.reject(error)
  },
)

export interface ValidationErrorShape {
  message: string
  errors: Record<string, string[]>
  status?: number
}

export function normalizeApiError(error: unknown): ValidationErrorShape {
  if (axios.isAxiosError<ApiEnvelope<unknown>>(error)) {
    const status = error.response?.status
    const payload = error.response?.data
    if (payload && typeof payload === 'object') {
      return {
        message:
          (payload as { message?: string }).message ||
          (status === 403
            ? 'You do not have permission to perform this action.'
            : 'Something went wrong. Please try again.'),
        errors: (payload as { errors?: Record<string, string[]> }).errors ?? {},
        status,
      }
    }
    if (error.code === 'ECONNABORTED') {
      return { message: 'The request timed out. Please try again.', errors: {} }
    }
    if (!error.response) {
      return {
        message: 'Cannot reach the GOSIKA RMS server. Check your connection and try again.',
        errors: {},
      }
    }
  }
  return { message: 'Something went wrong. Please try again.', errors: {} }
}

export async function getData<T>(url: string, params?: object): Promise<T> {
  const response = await api.get<ApiEnvelope<T>>(url, { params })
  return response.data.data
}

export async function getPaginated<T>(
  url: string,
  params?: object,
): Promise<{ data: T[]; meta: ApiEnvelope<T[]>['meta'] }> {
  const response = await api.get<ApiEnvelope<T[]>>(url, { params })
  return { data: response.data.data, meta: response.data.meta }
}

export async function postData<T>(url: string, body?: unknown): Promise<T> {
  const response = await api.post<ApiEnvelope<T>>(url, body)
  return response.data.data
}

export async function putData<T>(url: string, body?: unknown): Promise<T> {
  const response = await api.put<ApiEnvelope<T>>(url, body)
  return response.data.data
}

export async function patchData<T>(url: string, body?: unknown): Promise<T> {
  const response = await api.patch<ApiEnvelope<T>>(url, body)
  return response.data.data
}

export async function deleteData<T = void>(url: string): Promise<T> {
  const response = await api.delete<ApiEnvelope<T>>(url)
  return response.data.data
}
