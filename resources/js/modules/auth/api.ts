import { api, getData, patchData, postData, putData } from '@/lib/api/client'
import type { ApiEnvelope, AuthResponse, AuthUser } from '@/types'

export interface ForgotPasswordPayload {
  email: string
}

export interface ResetPasswordPayload {
  email: string
  token: string
  password: string
  password_confirmation: string
}

export interface UpdateProfilePayload {
  name: string
  email: string
  phone: string
  avatar_url: string
  current_password?: string
}

export interface ChangePasswordPayload {
  current_password: string
  password: string
  password_confirmation: string
}

export const authApi = {
  login: async (payload: { email: string; password: string; remember?: boolean }) => {
    const body = new URLSearchParams({
      email: payload.email,
      password: payload.password,
    })
    const response = await api.post<ApiEnvelope<AuthResponse>>('/auth/login', body, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })
    return response.data.data
  },

  me: () => getData<AuthUser>('/auth/me'),
  updateProfile: (payload: UpdateProfilePayload) => patchData<AuthUser>('/auth/profile', payload),
  changePassword: (payload: ChangePasswordPayload) =>
    putData<{ message: string }>('/auth/password', payload),

  logout: async () => {
    await api.post('/auth/logout')
  },

  forgotPassword: (payload: ForgotPasswordPayload) =>
    postData<{ message: string }>('/auth/forgot-password', payload),

  resetPassword: (payload: ResetPasswordPayload) =>
    postData<{ message: string }>('/auth/reset-password', payload),
}
