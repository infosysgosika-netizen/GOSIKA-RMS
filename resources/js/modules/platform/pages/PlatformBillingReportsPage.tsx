import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, FileSpreadsheet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataTable, type Column } from '@/components/ui/data-table'
import { Input, Select } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { ErrorState } from '@/components/ui/states'
import { normalizeApiError } from '@/lib/api/client'
import { titleCase } from '@/lib/utils'
import { platformApi } from '../api'

const REPORT_TYPES = [
  { value: 'revenue', label: 'Revenue report' },
  { value: 'invoice', label: 'Invoice report' },
  { value: 'payment', label: 'Payment report' },
  { value: 'outstanding', label: 'Outstanding balances' },
  { value: 'subscription', label: 'Subscriptions' },
  { value: 'renewal', label: 'Renewals' },
  { value: 'plan_distribution', label: 'Plan distribution' },
  { value: 'upgrade_downgrade', label: 'Upgrades & downgrades' },
  { value: 'refund', label: 'Refunds' },
  { value: 'failed_payments', label: 'Failed payments' },
]

export default function PlatformBillingReportsPage() {
  const [type, setType] = useState('revenue')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const report = useQuery({
    queryKey: ['platform', 'billing', 'reports', type, from, to],
    queryFn: () =>
      platformApi.billingReports({
        type,
        from: from || undefined,
        to: to || undefined,
      }),
  })

  const rows = report.data?.rows ?? []
  const keys = rows.length > 0 ? Object.keys(rows[0]) : []

  const columns: Column<Record<string, unknown>>[] = keys.map((key) => ({
    key,
    header: titleCase(key.replace(/_/g, ' ')),
    cell: (row) => {
      const value = row[key]
      if (value === null || value === undefined || value === '') return <span className="text-muted">—</span>
      return <span className="text-xs text-ink">{String(value)}</span>
    },
  }))

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Platform Billing"
        title="Billing reports"
        description="Analyze revenue, invoices, payments, outstanding balances, and subscription movements."
        actions={
          <Button
            variant="secondary"
            onClick={() => platformApi.exportBillingReport(type, { from: from || undefined, to: to || undefined })}
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        }
      />

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={type} onChange={(e) => setType(e.target.value)} className="sm:w-56" aria-label="Report type">
            {REPORT_TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="sm:w-40" aria-label="From date" />
          <span className="text-xs text-muted">to</span>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="sm:w-40" aria-label="To date" />
        </div>
      </Card>

      {report.isError ? (
        <Card>
          <ErrorState
            title="Could not load billing report"
            description={normalizeApiError(report.error).message}
            onRetry={() => report.refetch()}
          />
        </Card>
      ) : (
        <Card>
          <DataTable
            columns={columns}
            data={rows}
            loading={report.isLoading}
            rowKey={(row) => JSON.stringify(row)}
            emptyIcon={<FileSpreadsheet />}
            emptyTitle="No records for this report"
            emptyDescription="Try adjusting the report type or date range."
          />
        </Card>
      )}
    </div>
  )
}
