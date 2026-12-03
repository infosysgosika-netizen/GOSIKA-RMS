import { Activity } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState } from '@/components/ui'
import { timeAgo } from '@/lib/utils'

interface Props {
  items?: Array<{ id: number; description: string; user_name: string; created_at: string }>
}

export function RecentActivityFeed({ items = [] }: Props) {
  return (
    <Card className="h-full">
      <CardHeader>
        <div>
          <CardTitle>Recent activity</CardTitle>
          <CardDescription>Operational events across staff, orders, and system actions.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyState title="No recent activity" description="Activity updates will appear here as your team works." icon={<Activity />} />
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <div key={item.id} className="flex gap-3 border-b border-line/60 pb-4 last:border-0 last:pb-0">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-soft text-forest">
                  <Activity className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink">{item.description}</p>
                  <p className="mt-1 text-xs text-muted">
                    {item.user_name || 'System'} · {timeAgo(item.created_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
