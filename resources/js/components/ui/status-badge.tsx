import { Badge, type BadgeVariant } from '@/components/ui/badge'
import { titleCase } from '@/lib/utils'

const STATUS_MAP: Record<string, BadgeVariant> = {
  // generic
  active: 'success',
  inactive: 'neutral',
  pending: 'warning',
  suspended: 'danger',
  cancelled: 'danger',
  expired: 'neutral',
  trialing: 'info',
  trial: 'info',
  past_due: 'warning',
  failed: 'danger',
  paid: 'success',
  unpaid: 'neutral',
  partial: 'warning',
  partially_paid: 'warning',
  overdue: 'danger',
  initiated: 'info',
  refunded: 'info',
  partially_refunded: 'info',
  scheduled: 'info',
  applied: 'success',
  void: 'neutral',
  completed: 'success',
  confirmed: 'info',
  preparing: 'warning',
  ready: 'lime',
  served: 'forest',
  available: 'success',
  occupied: 'accent',
  reserved: 'info',
  cleaning: 'warning',
  open: 'success',
  closed: 'neutral',
  draft: 'neutral',
  approved: 'success',
  rejected: 'danger',
  low_stock: 'warning',
  out_of_stock: 'danger',
  in_stock: 'success',
  delivered: 'success',
  new: 'info',
  in_progress: 'warning',
  resolved: 'success',
  urgent: 'danger',
  high: 'danger',
  medium: 'warning',
  low: 'neutral',
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const key = status?.toLowerCase?.() ?? ''
  return (
    <Badge variant={STATUS_MAP[key] ?? 'neutral'} dot>
      {label ?? titleCase(status)}
    </Badge>
  )
}
