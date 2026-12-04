import { api, getData, postData } from '@/lib/api/client'
import type { AuthResponse, AuthUser } from '@/types'

export interface ForgotPasswordPayload {
  email: string
}

export interface ResetPasswordPayload {
  email: string
  token: string
  password: string
  password_confirmation: string
}

export const authApi = {
  login: (payload: { email: string; password: string; remember?: boolean }) =>
    postData<AuthResponse>('/auth/login', payload),

  me: () => getData<AuthUser>('/auth/me'),

  logout: async () => {
    await api.post('/auth/logout')
  },

  forgotPassword: (payload: ForgotPasswordPayload) =>
    postData<{ message: string }>('/auth/forgot-password', payload),

  resetPassword: (payload: ResetPasswordPayload) =>
    postData<{ message: string }>('/auth/reset-password', payload),
}
