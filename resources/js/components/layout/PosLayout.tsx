import { Link, Outlet } from 'react-router-dom'
import { ArrowLeft, Clock, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Logo } from '@/components/brand/Logo'
import { BranchSwitcher } from '@/components/layout/BranchSwitcher'
import { NotificationsMenu } from '@/components/layout/NotificationsMenu'
import { Avatar } from '@/components/ui/avatar'
import { cn, titleCase } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import { useUiStore } from '@/stores/ui-store'
import { usePosViewport } from '@/modules/pos/hooks/usePosViewport'

function LiveClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return (
    <span className="hidden items-center gap-1.5 text-xs tabular-nums text-white/60 md:inline-flex">
      <Clock className="h-3.5 w-3.5" />
      {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
    </span>
  )
}

export function PosLayout() {
  const user = useAuthStore((s) => s.user)
  const theme = useUiStore((s) => s.theme)
  const toggleTheme = useUiStore((s) => s.toggleTheme)
  const viewport = usePosViewport()
  const compact = viewport.isCompactLandscape
  const roleLabel = user?.roles?.[0] ? titleCase(user.roles[0].replace(/[-_]/g, ' ')) : 'Cashier'

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-canvas">
      <header
        className={cn(
          'pos-header pt-safe px-safe flex shrink-0 items-center gap-1.5 border-b border-white/10 bg-forest-950 text-white sm:gap-2.5',
          compact ? 'h-11 px-2.5' : 'px-2.5 py-1.5 sm:px-4',
        )}
      >
        <Link
          to="/app"
          aria-label="Back to dashboard"
          className="flex min-h-[40px] shrink-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime/50"
        >
          <span className="sm:hidden">
            <Logo variant="mark" size="sm" />
          </span>
          <span className="hidden sm:inline-flex">
            <Logo variant="light" size="sm" />
          </span>
        </Link>

        <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-lime sm:px-2">
          <span className="sm:hidden">POS</span>
          <span className="hidden sm:inline">Point of Sale</span>
        </span>

        <div className="min-w-0 flex-1 sm:ml-1 sm:flex-initial">
          <BranchSwitcher
            dark
            className={cn(
              'max-w-full',
              compact ? 'min-h-[34px] px-2 py-1' : 'min-h-[40px] sm:min-h-[38px]',
            )}
            nameClassName="max-w-[96px] min-[400px]:max-w-[130px] sm:max-w-[160px]"
          />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2.5">
          <LiveClock />

          <NotificationsMenu dark />

          <button
            type="button"
            onClick={toggleTheme}
            className={cn(
              'flex items-center justify-center rounded-lg border border-white/15 text-white/75 transition-colors hover:bg-white/10 hover:text-white',
              compact ? 'h-8 w-8' : 'h-10 w-10 sm:h-9 sm:w-9',
            )}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            title={theme === 'light' ? 'Dark mode' : 'Light mode'}
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          <div
            className="hidden items-center gap-2 lg:flex"
            title={user?.name ? `${user.name} · ${roleLabel}` : undefined}
          >
            <Avatar name={user?.name} src={user?.avatar_url} size="sm" />
            <div className="text-right">
              <p className="max-w-[120px] truncate text-xs font-semibold leading-tight">
                {user?.name}
              </p>
              <p className="text-[10px] leading-tight text-white/50">{roleLabel}</p>
            </div>
          </div>

          <Link
            to="/app"
            aria-label="Exit POS"
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 font-medium text-white/85 transition-colors hover:bg-white/10',
              compact
                ? 'h-8 px-2 text-[11px]'
                : 'h-10 px-2.5 text-xs sm:h-9 sm:px-3',
            )}
          >
            <ArrowLeft className="h-3.5 w-3.5 sm:hidden" />
            <span className="hidden min-[380px]:inline">Exit</span>
            <span className="hidden sm:inline">POS</span>
          </Link>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-hidden">
        <Outlet />
      </main>
    </div>
  )
}
