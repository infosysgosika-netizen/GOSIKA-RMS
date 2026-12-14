import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { authApi } from '@/modules/auth/api'
import { useAuthStore } from '@/stores/auth-store'
import { normalizeApiError } from '@/lib/api/client'
import { getPlatformHomePath } from '@/lib/permissions'

export function useLogin() {
  const setAuth = useAuthStore((s) => s.setAuth)
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: authApi.login,
    onSuccess: (data) => {
      setAuth(data.token, data.user)
      queryClient.clear()
      toast.success(`Welcome back, ${data.user.name.split(' ')[0]}`)
      const target = data.user.is_platform_admin
        ? getPlatformHomePath(data.user.permissions)
        : '/app'
      const from = (window.history.state?.usr?.from as string | undefined) ?? target
      navigate(from, { replace: true })
    },
    onError: (error) => {
      toast.error(normalizeApiError(error).message)
    },
  })
}

export function useLogout() {
  const logout = useAuthStore((s) => s.logout)
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      logout()
      queryClient.clear()
      navigate('/login', { replace: true })
    },
  })
}

export function useSession() {
  const token = useAuthStore((s) => s.token)
  const setUser = useAuthStore((s) => s.setUser)

  const query = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: authApi.me,
    enabled: Boolean(token),
    staleTime: 5 * 60_000,
    retry: 0,
  })

  useEffect(() => {
    if (query.data) setUser(query.data)
  }, [query.data, setUser])

  return query
}
