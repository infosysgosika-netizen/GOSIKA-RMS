import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth-store'
import { useSession } from '@/modules/auth/hooks'
import { Logo } from '@/components/brand/Logo'
import { Spinner } from '@/components/ui/states'

function SessionLoading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-canvas">
      <Logo size="lg" />
      <div className="flex items-center gap-2 text-xs font-medium text-muted">
        <Spinner className="h-4 w-4" /> Restoring your workspace…
      </div>
    </div>
  )
}

export function RequireAuth() {
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const location = useLocation()
  const session = useSession()

  useEffect(() => {
    if (session.isError) logout()
  }, [session.isError, logout])

  if (!token) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  if (!user) {
    return <SessionLoading />
  }

  return <Outlet />
}

export function RequirePlatformAdmin() {
  const user = useAuthStore((s) => s.user)
  if (!user) return <SessionLoading />
  if (!user.is_platform_admin) return <Navigate to="/app" replace />
  return <Outlet />
}

export function RequireTenantUser() {
  const user = useAuthStore((s) => s.user)
  if (!user) return <SessionLoading />
  if (user.is_platform_admin) return <Navigate to="/platform" replace />
  if (!user.tenant_id) return <Navigate to="/login" replace />
  return <Outlet />
}

export function RequirePermission({ permission }: { permission: string }) {
  const hasPermission = useAuthStore((s) => s.hasPermission)
  const user = useAuthStore((s) => s.user)
  if (!hasPermission(permission)) {
    return (
      <div className="page-container">
        <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-accent">Access restricted</p>
          <h1 className="mt-2 text-xl font-semibold text-ink">You don't have access to this area</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Your role at {user?.tenant?.name ?? 'this restaurant'} does not include this permission.
            Ask your owner or admin to update your role.
          </p>
        </div>
      </div>
    )
  }
  return <Outlet />
}

export { SessionLoading }
