import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bell, CheckCheck, CheckCircle2, Clock3, Filter, Package, ReceiptText, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Button, Card, CardContent, EmptyState, ErrorState, PageHeader, Pagination, StatusBadge } from '@/components/ui'
import { cn, timeAgo, titleCase } from '@/lib/utils'
import { notificationApi } from '../api'
import { useMarkAllNotificationsRead, useMarkNotificationRead } from '../hooks'

function iconForType(type: string) {
  const t = (type || '').toLowerCase()
  if (t.includes('order')) return ReceiptText
  if (t.includes('inventory') || t.includes('stock')) return Package
  if (t.includes('security') || t.includes('auth')) return ShieldAlert
  if (t.includes('payment') || t.includes('billing')) return CheckCircle2
  return Bell
}

export default function NotificationsPage() {
  const [page, setPage] = useState(1)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const markRead = useMarkNotificationRead()
  const markAll = useMarkAllNotificationsRead()

  const query = useQuery({
    queryKey: ['notifications', { page, unreadOnly }],
    queryFn: () => notificationApi.list({ page, per_page: 15, unread: unreadOnly ? 1 : undefined }),
  })

  const items = query.data?.data ?? []
  const unreadCount = useMemo(() => items.filter((n) => !n.read_at).length, [items])

  const handleMarkAll = async () => {
    try {
      await markAll.mutateAsync()
      toast.success('All notifications marked as read')
    } catch {
      toast.error('Could not mark notifications as read')
    }
  }

  const handleMarkOne = async (id: string) => {
    try {
      await markRead.mutateAsync(id)
    } catch {
      toast.error('Could not mark notification as read')
    }
  }

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Notifications"
        description="Stay up to date with orders, inventory, billing, and system activity."
        actions={
          <div className="flex items-center gap-2">
            <Button variant={unreadOnly ? 'primary' : 'secondary'} size="sm" onClick={() => { setUnreadOnly((v) => !v); setPage(1) }}>
              <Filter className="h-4 w-4" /> {unreadOnly ? 'Unread only' : 'All notifications'}
            </Button>
            <Button variant="secondary" size="sm" onClick={handleMarkAll} loading={markAll.isPending} disabled={items.length === 0}>
              <CheckCheck className="h-4 w-4" /> Mark all read
            </Button>
          </div>
        }
      >
        <div className="mt-2 flex items-center gap-2 text-xs text-muted">
          <Badge variant={unreadCount > 0 ? 'accent' : 'neutral'}>{unreadCount} unread on this page</Badge>
        </div>
      </PageHeader>

      <Card>
        <CardContent className="p-0">
          {query.isError ? (
            <div className="p-6"><ErrorState title="Could not load notifications" description="Notifications could not be fetched. Please try again." onRetry={() => query.refetch()} /></div>
          ) : query.isLoading ? (
            <div className="space-y-0">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex gap-4 border-b border-line px-5 py-4 last:border-0">
                  <div className="h-10 w-10 animate-pulse rounded-full bg-line/60" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-1/3 animate-pulse rounded bg-line/60" />
                    <div className="h-3 w-2/3 animate-pulse rounded bg-line/50" />
                  </div>
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Bell />}
              title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
              description={unreadOnly ? 'You are all caught up. Switch to all notifications to view earlier updates.' : 'Notifications about orders, inventory, and system events will appear here.'}
              action={unreadOnly ? <Button variant="secondary" onClick={() => setUnreadOnly(false)}>View all notifications</Button> : undefined}
            />
          ) : (
            <div>
              {items.map((item) => {
                const Icon = iconForType(item.type)
                const unread = !item.read_at
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => unread && handleMarkOne(item.id)}
                    className={cn('flex w-full gap-4 border-b border-line/70 px-5 py-4 text-left transition-colors last:border-0 hover:bg-[#FAFBF8]', unread && 'bg-soft/30')}
                  >
                    <span className={cn('mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full', unread ? 'bg-accent-50 text-accent-600' : 'bg-canvas text-muted')}>
                      <Icon className="h-4.5 w-4.5 h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className={cn('truncate text-sm text-ink', unread ? 'font-semibold' : 'font-medium')}>{item.title || titleCase(item.type)}</p>
                            {unread ? <span className="h-2 w-2 shrink-0 rounded-full bg-accent" /> : null}
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-muted">{item.message}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {item.type ? <StatusBadge status={item.type.includes('fail') || item.type.includes('error') ? 'failed' : item.type.includes('success') || item.type.includes('paid') ? 'active' : 'pending'} label={titleCase(item.type)} /> : null}
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-3 text-xs text-muted">
                        <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> {timeAgo(item.created_at)}</span>
                        {unread ? <span className="font-medium text-accent-600">Click to mark read</span> : <span>Read</span>}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </CardContent>
        {query.data?.meta ? (
          <div className="border-t border-line px-5 py-4">
            <Pagination meta={query.data.meta} page={page} onPageChange={setPage} totalLabel="notifications" />
          </div>
        ) : null}
      </Card>
    </div>
  )
}
