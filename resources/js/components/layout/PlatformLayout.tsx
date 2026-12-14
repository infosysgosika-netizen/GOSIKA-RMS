import { Outlet } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { platformNav } from '@/app/navigation'
import { Link } from 'react-router-dom'
import { Activity, ShieldCheck } from 'lucide-react'
import { useUiStore } from '@/stores/ui-store'
import { useAuthStore } from '@/stores/auth-store'
import { getPlatformHomePath } from '@/lib/permissions'

export function PlatformLayout() {
  const theme = useUiStore((s) => s.theme)
  const permissions = useAuthStore((s) => s.user?.permissions ?? [])

  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar
        groups={platformNav}
        variant={theme === 'dark' ? 'dark' : 'light'}
        homeTo={getPlatformHomePath(permissions)}
        footer={
          <div className={theme === 'dark' ? 'rounded-xl border border-white/10 bg-white/5 p-3.5' : 'rounded-xl border border-line bg-canvas p-3.5'}>
            <p className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] ${theme === 'dark' ? 'text-lime' : 'text-forest'}`}>
              <ShieldCheck className="h-3 w-3" /> Platform access
            </p>
            <p className={`mt-1 text-[11px] leading-relaxed ${theme === 'dark' ? 'text-white/45' : 'text-muted'}`}>
              All actions are audited. Support impersonation requires an approved ticket.
            </p>
            <Link
              to="/platform/audit-logs"
              className={`mt-2 inline-flex items-center gap-1 text-[10px] font-semibold ${theme === 'dark' ? 'text-white/70 hover:text-white' : 'text-forest hover:text-forest-700'}`}
            >
              <Activity className="h-3 w-3" /> View audit trail
            </Link>
          </div>
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar variant={theme === 'dark' ? 'dark' : 'light'} context="platform" />
        <main className="min-w-0 flex-1 animate-fade-in">
          <Outlet />
        </main>
        <footer className="border-t border-line px-6 py-4 text-[11px] text-muted">
          <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-1 sm:flex-row">
            <span>GOSIKA INFOSYS PVT. LTD. · Super Admin Control Center</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#177245]" /> All systems operational
            </span>
          </div>
        </footer>
      </div>
    </div>
  )
}
