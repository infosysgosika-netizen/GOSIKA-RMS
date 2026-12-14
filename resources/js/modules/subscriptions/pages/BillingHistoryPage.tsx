import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Calendar, History } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  StatusBadge,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { formatCurrency, formatDate, formatDateTime, titleCase } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import { billingApi } from '../api'

export default function BillingHistoryPage() {
  const defaultCurrency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')

  const query = useQuery({
    queryKey: ['billing', 'history'],
    queryFn: billingApi.listHistory,
  })

  const items = query.data ?? []

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Subscription History"
        description="Timeline of plan changes, renewals, upgrades, and scheduled downgrades."
        actions={
          <Link to="/app/billing">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" /> Back to Billing
            </Button>
          </Link>
        }
      />

      {query.isLoading ? (
        <Card>
          <CardContent className="space-y-4">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </CardContent>
        </Card>
      ) : query.isError ? (
        <ErrorState
          title="Could not load subscription history"
          description={normalizeApiError(query.error).message}
          onRetry={() => query.refetch()}
        />
      ) : items.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={<History className="h-5 w-5" />}
              title="No subscription history yet"
              description="Plan upgrades, downgrades, and renewals will be recorded here."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="relative space-y-4 pl-6 before:absolute before:bottom-2 before:left-2.5 before:top-2 before:w-px before:bg-line">
          {items.map((item) => {
            const prevPlan = item.previous_plan ?? item.from_plan
            const nextPlan = item.new_plan ?? item.to_plan ?? item.plan
            const changeType = item.change_type ?? item.action ?? 'subscription_update'
            const reason = item.reason ?? item.notes
            const currency = item.currency || defaultCurrency

            return (
              <div key={item.id} className="relative">
                <span className="absolute -left-[21px] top-5 h-3 w-3 rounded-full border-2 border-white bg-forest ring-1 ring-line" />
                <Card>
                  <CardContent className="space-y-3 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{titleCase(changeType)}</Badge>
                          <Badge variant="neutral">{titleCase(item.billing_cycle)}</Badge>
                          <StatusBadge status={item.status} />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1 text-sm font-semibold text-ink">
                          {prevPlan ? (
                            <>
                              <span className="text-muted">{prevPlan.name}</span>
                              <ArrowRight className="h-3.5 w-3.5 text-muted" />
                            </>
                          ) : null}
                          <span>{nextPlan?.name ?? 'Subscription Plan'}</span>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-base font-bold tabular-nums text-ink">
                          {formatCurrency(item.amount, currency)}
                        </p>
                        {item.invoice_number ? (
                          item.invoice_id ? (
                            <Link
                              to={`/app/billing/invoices/${item.invoice_id}`}
                              className="font-mono text-xs font-medium text-forest hover:underline"
                            >
                              {item.invoice_number}
                            </Link>
                          ) : (
                            <p className="font-mono text-xs text-muted">{item.invoice_number}</p>
                          )
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 border-t border-line pt-3 text-xs text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        Recorded {formatDateTime(item.created_at)}
                      </span>
                      {item.starts_at || item.ends_at ? (
                        <span>
                          Period: {formatDate(item.starts_at)} – {formatDate(item.ends_at)}
                        </span>
                      ) : null}
                      {item.effective_at ? (
                        <span>Effective: {formatDate(item.effective_at)}</span>
                      ) : null}
                    </div>

                    {reason ? (
                      <p className="rounded-lg bg-canvas/60 px-3 py-2 text-xs text-muted">
                        {reason}
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
