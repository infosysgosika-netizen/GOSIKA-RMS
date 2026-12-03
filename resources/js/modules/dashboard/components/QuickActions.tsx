import { Link } from 'react-router-dom'
import { BarChart3, ChefHat, PlusCircle, ShoppingCart } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui'
import { cn } from '@/lib/utils'

const ACTIONS = [
  { title: 'New POS order', description: 'Start a new order from the point of sale.', to: '/pos', icon: ShoppingCart, tone: 'bg-forest text-white' },
  { title: 'Kitchen display', description: 'Monitor tickets and preparation status.', to: '/kitchen', icon: ChefHat, tone: 'bg-accent-50 text-accent-600' },
  { title: 'Add product', description: 'Create a menu item or update catalog.', to: '/app/products', icon: PlusCircle, tone: 'bg-soft text-forest' },
  { title: 'View reports', description: 'Analyze sales, orders, and performance.', to: '/app/reports', icon: BarChart3, tone: 'bg-[#EFF6FF] text-[#2563EB]' },
]

export function QuickActions() {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Quick actions</CardTitle>
          <CardDescription>Common workflows for daily restaurant operations.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {ACTIONS.map((action) => (
            <Link
              key={action.to}
              to={action.to}
              className="group rounded-xl border border-line bg-[#FBFCFA] p-4 transition-all hover:-translate-y-0.5 hover:border-forest/25 hover:shadow-card"
            >
              <span className={cn('inline-flex h-10 w-10 items-center justify-center rounded-lg', action.tone)}>
                <action.icon className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-semibold text-ink">{action.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{action.description}</p>
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
