import { Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState } from '@/components/ui'
import { formatCurrency, formatNumber } from '@/lib/utils'
import type { SalesPoint } from '@/types'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

interface Props {
  data?: SalesPoint[]
  currency?: string
}

function ChartTooltip({ active, payload, label, currency }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 shadow-pop">
      <p className="text-xs font-semibold text-ink">{label}</p>
      {payload.map((entry: any) => (
        <p key={entry.dataKey} className="mt-1 text-xs text-muted">
          <span style={{ color: entry.color }} className="font-medium">
            {entry.name}:{' '}
          </span>
          {entry.dataKey === 'sales' ? formatCurrency(entry.value, currency) : formatNumber(entry.value)}
        </p>
      ))}
    </div>
  )
}

export function SalesOverviewChart({ data = [], currency = 'NPR' }: Props) {
  return (
    <Card className="h-full">
      <CardHeader>
        <div>
          <CardTitle>Sales overview</CardTitle>
          <CardDescription>Revenue and order volume across the selected period.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="h-[340px]">
        {data.length === 0 ? (
          <EmptyState title="No sales data" description="Sales and order trends will appear here once orders are recorded." />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#173D32" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#173D32" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="ordersFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#E87532" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#E87532" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#E4E6DD" strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#6B7280' }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="sales" tick={{ fontSize: 12, fill: '#6B7280' }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="orders" orientation="right" tick={{ fontSize: 12, fill: '#6B7280' }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip currency={currency} />} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area yAxisId="sales" type="monotone" dataKey="sales" name="Sales" stroke="#173D32" fill="url(#salesFill)" strokeWidth={2.5} />
              <Area yAxisId="orders" type="monotone" dataKey="orders" name="Orders" stroke="#E87532" fill="url(#ordersFill)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
