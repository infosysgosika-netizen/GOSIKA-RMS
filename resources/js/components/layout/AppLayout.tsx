import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { restaurantNav } from '@/app/navigation'
import { useAuthStore } from '@/stores/auth-store'
import { PlanUsageCard } from '@/components/layout/PlanUsageCard'

export function AppLayout() {
  const user = useAuthStore((s) => s.user)
  const location = useLocation()

  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar
        groups={restaurantNav}
        homeTo="/app"
        footer={<PlanUsageCard />}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main key={location.pathname} className="min-w-0 flex-1 animate-fade-in">
          <Outlet />
        </main>
        <footer className="border-t border-line px-6 py-4 text-[11px] text-muted">
          <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-1 sm:flex-row">
            <span>© {new Date().getFullYear()} GOSIKA INFOSYS PVT. LTD. All rights reserved.</span>
            <span>
              Signed in as <span className="font-medium text-ink">{user?.name}</span> · GOSIKA RMS v1.0
            </span>
          </div>
        </footer>
      </div>
    </div>
  )
}
