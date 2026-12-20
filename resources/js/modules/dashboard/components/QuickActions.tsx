import { Link } from 'react-router-dom'
import {
  BarChart3,
  Boxes,
  ChefHat,
  PlusCircle,
  ReceiptText,
  ShoppingCart,
  Truck,
  Users,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui'
import { getIndustryWorkspace, type IndustryQuickAction } from '@/config/industry-workspaces'
import { cn } from '@/lib/utils'

const ICON_MAP: Record<IndustryQuickAction['icon'], React.ComponentType<{ className?: string }>> = {
  pos: ShoppingCart,
  kitchen: ChefHat,
  product: PlusCircle,
  report: BarChart3,
  sales: ReceiptText,
  inventory: Boxes,
  customer: Users,
  supplier: Truck,
  fiscal: ReceiptText,
}

export function QuickActions({ businessType }: { businessType?: string | null }) {
  const ws = getIndustryWorkspace(businessType)

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Quick actions</CardTitle>
          <CardDescription>Common workflows for daily {ws.shortLabel.toLowerCase()} operations.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {ws.quickActions.map((action) => {
            const Icon = ICON_MAP[action.icon] ?? ShoppingCart
            return (
              <Link
                key={`${action.to}-${action.title}`}
                to={action.to}
                className="group rounded-xl border border-line bg-[#FBFCFA] p-4 transition-all hover:-translate-y-0.5 hover:border-forest/25 hover:shadow-card"
              >
                <span className={cn('inline-flex h-10 w-10 items-center justify-center rounded-lg', action.tone)}>
                  <Icon className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-ink">{action.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">{action.description}</p>
              </Link>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
