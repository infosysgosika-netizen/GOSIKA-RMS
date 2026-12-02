import { Outlet } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { platformNav } from '@/app/navigation'
import { Link } from 'react-router-dom'
import { Activity, ShieldCheck } from 'lucide-react'

export function PlatformLayout() {
  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar
        groups={platformNav}
        variant="dark"
        homeTo="/platform"
        footer={
          <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-lime">
              <ShieldCheck className="h-3 w-3" /> Platform access
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-white/45">
              All actions are audited. Support impersonation requires an approved ticket.
            </p>
            <Link
              to="/platform/audit-logs"
              className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-white/70 hover:text-white"
            >
              <Activity className="h-3 w-3" /> View audit trail
            </Link>
          </div>
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar variant="light" context="platform" />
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
