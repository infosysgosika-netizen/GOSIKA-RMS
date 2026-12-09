import { useQuery } from '@tanstack/react-query'
import { Bell, CheckCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuthStore } from '@/stores/auth-store'
import { notificationApi } from '@/modules/notifications/api'
import { useMarkNotificationRead, useMarkAllNotificationsRead } from '@/modules/notifications/hooks'
import { timeAgo } from '@/lib/utils'

export function NotificationsMenu({ dark }: { dark?: boolean }) {
  const user = useAuthStore((s) => s.user)
  const enabled = Boolean(user && !user.is_platform_admin)
  const { data } = useQuery({
    queryKey: ['notifications', 'menu'],
    queryFn: () => notificationApi.list({ per_page: 6 }),
    enabled,
    refetchInterval: 60_000,
  })
  const markRead = useMarkNotificationRead()
  const markAll = useMarkAllNotificationsRead()
  const items = data?.data ?? []
  const unread = items.filter((n) => !n.read_at).length

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={
            dark
              ? 'relative rounded-lg p-2 text-white/70 transition-colors hover:bg-white/10 hover:text-white'
              : 'relative rounded-lg p-2 text-muted transition-colors hover:bg-canvas hover:text-ink'
          }
          aria-label="Notifications"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unread > 0 ? (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9px] font-bold text-white ring-2 ring-surface">
              {unread > 9 ? '9+' : unread}
            </span>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[min(340px,calc(100vw-1rem))] p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="text-sm font-semibold text-ink">Notifications</p>
          <button
            type="button"
            onClick={() => markAll.mutate()}
            disabled={markAll.isPending || unread === 0}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-forest disabled:opacity-40"
          >
            <CheckCheck className="h-3.5 w-3.5" /> Mark all read
          </button>
        </div>
        <div className="max-h-[340px] overflow-y-auto">
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted">You're all caught up.</p>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => !item.read_at && markRead.mutate(item.id)}
                className="flex w-full gap-3 border-b border-line/60 px-4 py-3 text-left transition-colors last:border-0 hover:bg-[#FAFBF8]"
              >
                <span
                  className={
                    item.read_at
                      ? 'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-line'
                      : 'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent'
                  }
                />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-ink">{item.title}</span>
                  <span className="mt-0.5 block line-clamp-2 text-[11px] leading-relaxed text-muted">{item.message}</span>
                  <span className="mt-1 block text-[10px] text-muted/80">{timeAgo(item.created_at)}</span>
                </span>
              </button>
            ))
          )}
        </div>
        <div className="border-t border-line p-2">
          <Link
            to={user?.is_platform_admin ? '/platform/support' : '/app/notifications'}
            className="block rounded-md px-3 py-2 text-center text-xs font-semibold text-forest hover:bg-soft"
          >
            View all notifications
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
