import { Link, Outlet } from 'react-router-dom'
import { Clock, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Logo } from '@/components/brand/Logo'
import { BranchSwitcher } from '@/components/layout/BranchSwitcher'
import { useAuthStore } from '@/stores/auth-store'
import { useUiStore } from '@/stores/ui-store'

function LiveClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-white/60">
      <Clock className="h-3.5 w-3.5" />
      {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
    </span>
  )
}

export function PosLayout() {
  const user = useAuthStore((s) => s.user)
  const theme = useUiStore((s) => s.theme)
  const toggleTheme = useUiStore((s) => s.toggleTheme)

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas">
      <header className="flex h-14 shrink-0 items-center gap-3 bg-forest-950 px-4 text-white">
        <Link to="/app" aria-label="Back to dashboard">
          <Logo variant="light" size="sm" />
        </Link>
        <span className="hidden rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-lime sm:inline">
          Point of Sale
        </span>
        <div className="ml-2 hidden sm:block">
          <BranchSwitcher dark />
        </div>
        <div className="ml-auto flex items-center gap-4">
          <LiveClock />
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-lg border border-white/15 p-2 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            title={theme === 'light' ? 'Dark mode' : 'Light mode'}
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
          <div className="hidden text-right sm:block">
            <p className="text-xs font-semibold leading-tight">{user?.name}</p>
            <p className="text-[10px] leading-tight text-white/45">Cashier</p>
          </div>
          <Link
            to="/app"
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/80 transition-colors hover:bg-white/10"
          >
            Exit POS
          </Link>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-hidden">
        <Outlet />
      </main>
    </div>
  )
}
