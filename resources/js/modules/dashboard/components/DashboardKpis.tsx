import { BarChart3, Clock3, ReceiptText, ShoppingBag, Table2, TrendingUp, Wallet, XCircle } from 'lucide-react'
import { StatCard, StatSkeleton } from '@/components/ui'
import { formatCurrency, formatNumber } from '@/lib/utils'
import { getIndustryWorkspace } from '@/config/industry-workspaces'
import type { DashboardSummary } from '@/types'

interface Props {
  summary?: DashboardSummary
  loading?: boolean
  currency?: string
  businessType?: string | null
}

export function DashboardKpis({ summary, loading, currency = 'NPR', businessType }: Props) {
  const ws = getIndustryWorkspace(businessType)
  const isRestaurant = ws.code === 'restaurant'

  if (loading || !summary) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: isRestaurant ? 8 : 6 }).map((_, i) => (
          <StatSkeleton key={i} />
        ))}
      </div>
    )
  }

  const cards = isRestaurant
    ? [
        {
          label: "Today's orders",
          value: formatNumber(summary.today_orders),
          hint: `${summary.orders_change_percent >= 0 ? '+' : ''}${summary.orders_change_percent.toFixed(1)}% vs previous period`,
          change: summary.orders_change_percent,
          icon: <ShoppingBag />,
          href: '/app/orders',
        },
        {
          label: "Today's revenue",
          value: formatCurrency(summary.today_revenue, currency),
          hint: 'Gross sales for selected period',
          change: summary.sales_change_percent,
          icon: <Wallet />,
          href: '/app/reports?report=sales',
          tone: 'accent' as const,
        },
        {
          label: 'Average order value',
          value: formatCurrency(summary.average_order_value, currency),
          hint: 'Revenue per completed order',
          icon: <ReceiptText />,
          href: '/app/reports?report=orders',
        },
        {
          label: 'Active tables',
          value: `${formatNumber(summary.active_tables)} / ${formatNumber(summary.total_tables)}`,
          hint: 'Currently occupied floor tables',
          icon: <Table2 />,
          href: '/app/tables',
        },
        {
          label: 'Pending kitchen orders',
          value: formatNumber(summary.pending_kitchen_orders),
          hint: 'Tickets waiting in kitchen flow',
          icon: <Clock3 />,
          href: '/kitchen',
        },
        {
          label: 'Completed orders',
          value: formatNumber(summary.completed_orders),
          hint: 'Successfully closed orders',
          icon: <BarChart3 />,
          href: '/app/orders?status=completed',
        },
        {
          label: 'Cancelled orders',
          value: formatNumber(summary.cancelled_orders),
          hint: 'Requires attention if rising',
          icon: <XCircle />,
          href: '/app/orders?status=cancelled',
        },
        {
          label: 'Sales growth',
          value: `${summary.sales_change_percent > 0 ? '+' : ''}${summary.sales_change_percent.toFixed(1)}%`,
          hint: 'Compared with previous period',
          change: summary.sales_change_percent,
          icon: <TrendingUp />,
          href: '/app/reports',
        },
      ]
    : [
        {
          label: ws.isServiceOnly ? "Today's invoices" : "Today's bills",
          value: formatNumber(summary.today_orders),
          hint: `${summary.orders_change_percent >= 0 ? '+' : ''}${summary.orders_change_percent.toFixed(1)}% vs previous period`,
          change: summary.orders_change_percent,
          icon: <ShoppingBag />,
          href: '/app/sales',
        },
        {
          label: "Today's revenue",
          value: formatCurrency(summary.today_revenue, currency),
          hint: 'Gross sales for selected period',
          change: summary.sales_change_percent,
          icon: <Wallet />,
          href: '/app/reports?report=sales',
          tone: 'accent' as const,
        },
        {
          label: ws.isServiceOnly ? 'Average invoice value' : 'Average bill value',
          value: formatCurrency(summary.average_order_value, currency),
          hint: 'Revenue per finalized bill',
          icon: <ReceiptText />,
          href: '/app/sales',
        },
        {
          label: 'Completed bills',
          value: formatNumber(summary.completed_orders),
          hint: 'Successfully finalized sales',
          icon: <BarChart3 />,
          href: '/app/sales',
        },
        {
          label: 'Cancelled bills',
          value: formatNumber(summary.cancelled_orders),
          hint: 'Voided or cancelled transactions',
          icon: <XCircle />,
          href: '/app/sales',
        },
        {
          label: 'Sales growth',
          value: `${summary.sales_change_percent > 0 ? '+' : ''}${summary.sales_change_percent.toFixed(1)}%`,
          hint: 'Compared with previous period',
          change: summary.sales_change_percent,
          icon: <TrendingUp />,
          href: '/app/reports',
        },
      ]

  return (
    <div className={`grid gap-4 sm:grid-cols-2 ${isRestaurant ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
      {cards.map((card) => (
        <StatCard key={card.label} {...card} />
      ))}
    </div>
  )
}
