import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogOut, Menu, Moon, Settings, Sun, User as UserIcon } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { BranchSwitcher } from '@/components/layout/BranchSwitcher'
import { NotificationsMenu } from '@/components/layout/NotificationsMenu'
import { useAuthStore } from '@/stores/auth-store'
import { useUiStore } from '@/stores/ui-store'
import { useLogout } from '@/modules/auth/hooks'

interface TopbarProps {
  variant?: 'light' | 'dark'
  context?: 'restaurant' | 'platform'
}

export function Topbar({ variant = 'light', context = 'restaurant' }: TopbarProps) {
  const user = useAuthStore((s) => s.user)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const theme = useUiStore((s) => s.theme)
  const toggleTheme = useUiStore((s) => s.toggleTheme)
  const logout = useLogout()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const dark = variant === 'dark'

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault()
    const query = search.trim()
    if (!query) return
    if (context === 'platform') {
      navigate(`/platform/businesses?search=${encodeURIComponent(query)}`)
      return
    }
    navigate(`/app/orders?search=${encodeURIComponent(query)}`)
  }

  return (
    <header
      className={
        dark
          ? 'sticky top-0 z-20 flex h-[var(--topbar-height)] items-center gap-3 border-b border-white/10 bg-forest-950/95 px-4 backdrop-blur sm:px-6'
          : 'sticky top-0 z-20 flex h-[var(--topbar-height)] items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-6'
      }
    >
      <button
        type="button"
        onClick={toggleSidebar}
        className={
          dark
            ? 'rounded-md p-2 text-white/70 hover:bg-white/10 lg:hidden'
            : 'rounded-md p-2 text-muted hover:bg-canvas lg:hidden'
        }
        aria-label="Open navigation"
      >
        <Menu className="h-5 w-5" />
      </button>

      {context === 'restaurant' ? (
        <div className="hidden md:block">
          <BranchSwitcher dark={dark} />
        </div>
      ) : (
        <div className="hidden md:flex items-center gap-2 text-xs font-medium text-muted">
          <span className="inline-flex h-1.5 w-1.5 rounded-full bg-lime" />
          Platform Control Center
        </div>
      )}

      <form onSubmit={submitSearch} className="ml-auto hidden max-w-xs flex-1 lg:block">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={context === 'platform' ? 'Search businesses…' : 'Search orders, customers…'}
          className={
            dark
              ? 'h-9 w-full rounded-lg border border-white/15 bg-white/5 px-3 text-[13px] text-white placeholder:text-white/35 focus:border-lime/50 focus:outline-none'
              : 'h-9 w-full rounded-lg border border-line bg-[#FAFBF8] px-3 text-[13px] text-ink placeholder:text-muted/60 focus:border-forest/40 focus:outline-none focus:ring-2 focus:ring-forest/10'
          }
        />
      </form>

      <div className="ml-auto flex items-center gap-1.5 lg:ml-0">
        <button
          type="button"
          onClick={toggleTheme}
          className={
            dark
              ? 'rounded-lg p-2 text-white/70 transition-colors hover:bg-white/10'
              : 'rounded-lg p-2 text-muted transition-colors hover:bg-canvas hover:text-ink'
          }
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          title={theme === 'light' ? 'Dark mode' : 'Light mode'}
        >
          {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
        <NotificationsMenu dark={dark} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={`flex items-center gap-2 rounded-lg p-1 pr-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-forest/30 ${
                dark ? 'hover:bg-white/10' : 'hover:bg-black/5'
              }`}
              aria-label="Account menu"
            >
              <Avatar name={user?.name} src={user?.avatar_url} size="sm" />
              <span className="hidden text-left sm:block">
                <span className={dark ? 'block text-xs font-semibold leading-tight text-white' : 'block text-xs font-semibold leading-tight text-ink'}>
                  {user?.name}
                </span>
                <span className={dark ? 'block text-[10px] leading-tight text-white/50' : 'block text-[10px] leading-tight text-muted'}>
                  {user?.is_platform_admin ? 'Super Admin' : (user?.roles?.[0]?.replace(/[-_]/g, ' ') ?? 'Staff')}
                </span>
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/account">
                <UserIcon className="h-4 w-4" /> Profile & security
              </Link>
            </DropdownMenuItem>
            {context === 'restaurant' ? (
              <DropdownMenuItem asChild>
                <Link to="/app/settings">
                  <Settings className="h-4 w-4" /> Restaurant settings
                </Link>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="danger" disabled={logout.isPending} onSelect={() => logout.mutate()}>
              <LogOut className="h-4 w-4" /> {logout.isPending ? 'Signing out…' : 'Sign out'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
