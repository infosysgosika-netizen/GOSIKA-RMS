import { Link, NavLink } from 'react-router-dom'
import { X } from 'lucide-react'
import type { NavGroup } from '@/app/navigation'
import { Logo } from '@/components/brand/Logo'
import { useAuthStore } from '@/stores/auth-store'
import { useUiStore } from '@/stores/ui-store'
import { cn } from '@/lib/utils'

interface SidebarProps {
  groups: NavGroup[]
  variant?: 'light' | 'dark'
  footer?: React.ReactNode
  homeTo: string
}

export function Sidebar({ groups, variant = 'light', footer, homeTo }: SidebarProps) {
  const hasPermission = useAuthStore((s) => s.hasPermission)
  const user = useAuthStore((s) => s.user)
  const sidebarOpen = useUiStore((s) => s.sidebarOpen)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)
  const dark = variant === 'dark'

  const enabledModules = (
    user?.tenant as { enabled_modules?: string[] } | null | undefined
  )?.enabled_modules ?? ['core', 'catalog', 'inventory', 'purchasing', 'sales', 'finance', 'restaurant']

  const content = (
    <div className={cn('flex h-full flex-col', dark ? 'bg-forest-950 text-white' : 'bg-surface')}>
      <div
        className={cn(
          'flex h-[var(--topbar-height)] shrink-0 items-center justify-between px-5',
          dark ? 'border-b border-white/10' : 'border-b border-line',
        )}
      >
        <Link to={homeTo} onClick={() => setSidebarOpen(false)} aria-label="GOSIKA home">
          <Logo variant={dark ? 'light' : 'default'} />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className={cn(
            'rounded-md p-1.5 lg:hidden',
            dark ? 'text-white/70 hover:bg-white/10' : 'text-muted hover:bg-canvas',
          )}
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-5">
        {groups.map((group) => {
          const visibleItems = group.items.filter((item) => {
            if (item.permission && !hasPermission(item.permission)) return false
            if (item.module && !user?.is_platform_admin && !enabledModules.includes(item.module)) {
              return false
            }
            if (item.excludeModule && !user?.is_platform_admin && enabledModules.includes(item.excludeModule)) {
              return false
            }
            return true
          })
          if (visibleItems.length === 0) return null
          return (
            <div key={group.label}>
              <p
                className={cn(
                  'px-3 pb-1.5 text-2xs font-semibold uppercase tracking-[0.1em]',
                  dark ? 'text-white/35' : 'text-muted/80',
                )}
              >
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {visibleItems.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'group flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
                          isActive
                            ? dark
                              ? 'bg-white/10 text-white shadow-inset'
                              : 'bg-soft text-forest'
                            : dark
                              ? 'text-white/65 hover:bg-white/5 hover:text-white'
                              : 'text-muted hover:bg-canvas hover:text-forest',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span
                            className={cn(
                              'flex h-5 w-5 items-center justify-center',
                              isActive
                                ? dark
                                  ? 'text-lime'
                                  : 'text-forest'
                                : dark
                                  ? 'text-white/45'
                                  : 'text-muted',
                            )}
                          >
                            <item.icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
                          </span>
                          <span className="truncate">{item.label}</span>
                          {item.isPos || item.label === 'Restaurant POS' || item.label === 'Retail POS' ? (
                            <span
                              className={cn(
                                'ml-auto rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider',
                                dark ? 'bg-lime text-forest-950' : 'bg-forest text-white',
                              )}
                            >
                              POS
                            </span>
                          ) : null}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </nav>

      {footer ? (
        <div className={cn('shrink-0 border-t p-3', dark ? 'border-white/10' : 'border-line')}>{footer}</div>
      ) : null}
    </div>
  )

  return (
    <>
      <aside className="hidden w-[var(--sidebar-width)] shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 z-30 w-[var(--sidebar-width)]">{content}</div>
      </aside>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-forest-950/50 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 left-0 w-[280px] animate-fade-in shadow-pop">{content}</div>
        </div>
      ) : null}
    </>
  )
}
