import { Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState } from '@/components/ui'
import { formatCurrency, formatNumber } from '@/lib/utils'

interface Props {
  items?: Array<{ id: number; name: string; image_url?: string | null; quantity: number; revenue: number }>
  currency?: string
}

export function BestSellersList({ items = [], currency = 'NPR' }: Props) {
  const maxRevenue = Math.max(1, ...items.map((i) => Number(i.revenue || 0)))

  return (
    <Card className="h-full">
      <CardHeader>
        <div>
          <CardTitle>Best-selling products</CardTitle>
          <CardDescription>Top products by revenue in the selected period.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyState title="No product sales yet" description="Best sellers will appear after orders include products." />
        ) : (
          <div className="space-y-4">
            {items.map((item, index) => {
              const width = Math.max(6, (Number(item.revenue || 0) / maxRevenue) * 100)
              return (
                <div key={item.id ?? `${item.name}-${index}`}>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          loading="lazy"
                          className="h-9 w-9 shrink-0 rounded-lg object-cover"
                        />
                      ) : null}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{item.name}</p>
                        <p className="text-xs text-muted">{formatNumber(item.quantity)} sold</p>
                      </div>
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-ink">{formatCurrency(item.revenue, currency)}</p>
                  </div>
                  <div className="h-2 rounded-full bg-soft">
                    <div className="h-2 rounded-full bg-forest" style={{ width: `${width}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
