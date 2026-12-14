import { Navigate } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { PlatformLayout } from '@/components/layout/PlatformLayout'
import { useAuthStore } from '@/stores/auth-store'

export function AccountPortalLayout() {
  const user = useAuthStore((state) => state.user)

  if (user?.is_platform_admin) return <PlatformLayout />
  if (user?.tenant_id) return <AppLayout />

  return <Navigate to="/login" replace />
}
