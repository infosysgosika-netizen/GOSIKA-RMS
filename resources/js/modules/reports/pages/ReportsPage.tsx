import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, Download, FileSpreadsheet, Info, Printer } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  ErrorState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  StatCard,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { exportBusinessCsv, exportBusinessExcel, printBusinessReport } from '@/lib/report-export'
import { PERMISSIONS } from '@/lib/permissions'
import { dateRangeFor, formatCurrency, formatDateTime } from '@/lib/utils'
import { businessApi } from '@/modules/business/api'
import { useAuthStore } from '@/stores/auth-store'
import { reportsApi, type ReportKey } from '../api'

const REPORT_TYPES: Array<{ key: ReportKey; label: string }> = [
  { key: 'sales', label: 'Sales report' },
  { key: 'orders', label: 'Order report' },
  { key: 'products', label: 'Product performance' },
  { key: 'categories', label: 'Category performance' },
  { key: 'branches', label: 'Branch performance' },
  { key: 'cashiers', label: 'Cashier performance' },
  { key: 'waiters', label: 'Waiter performance' },
  { key: 'tax', label: 'Tax report' },
  { key: 'discounts', label: 'Discount report' },
  { key: 'payments', label: 'Payment report' },
  { key: 'inventory', label: 'Inventory valuation' },
  { key: 'stock-movements', label: 'Stock movement report' },
  { key: 'wastage', label: 'Wastage report' },
  { key: 'profit', label: 'Profit & cost report' },
]

export default function ReportsPage() {
  const user = useAuthStore((s) => s.user)
  const currency = user?.tenant?.currency ?? 'NPR'
  const branches = user?.branches ?? []
  const canExport = useAuthStore((s) => s.hasPermission(PERMISSIONS.REPORT_EXPORT))
  const enabledModules = (user?.tenant as { enabled_modules?: string[] } | null | undefined)?.enabled_modules ?? ['restaurant']
  const isRestaurant = enabledModules.includes('restaurant')
  const availableReports = REPORT_TYPES.filter(
    (item) => isRestaurant || !['waiters', 'wastage'].includes(item.key),
  )

  const initialRange = dateRangeFor('month')
  const [report, setReport] = useState<ReportKey>('sales')
  const [from, setFrom] = useState(initialRange.from)
  const [to, setTo] = useState(initialRange.to)
  const [branchId, setBranchId] = useState<string>('all')

  const profileQuery = useQuery({
    queryKey: ['business', 'profile'],
    queryFn: () => businessApi.profile(),
    staleTime: 60_000,
  })

  const query = useQuery({
    queryKey: ['reports', report, { from, to, branchId }],
    queryFn: () => reportsApi.get(report, { from, to, branch_id: branchId }),
  })

  const buildReportMeta = () => {
    const profile = profileQuery.data?.profile
    const tenant = profileQuery.data?.tenant
    const branchLabel =
      branchId === 'all'
        ? 'All accessible branches'
        : branches.find((b) => String(b.id) === String(branchId))?.name ?? 'Selected branch'
    return {
      businessName: tenant?.name ?? user?.tenant?.name ?? 'GOSIKA Business',
      legalName: profile?.legal_name ?? tenant?.name ?? user?.tenant?.name,
      address: tenant?.address,
      city: tenant?.city,
      phone: tenant?.phone,
      email: user?.email,
      panNumber: profile?.pan_number,
      vatNumber: profile?.vat_registered ? profile?.vat_number : null,
      branchLabel,
      dateFrom: from,
      dateTo: to,
      currency,
      generatedBy: user?.name,
    }
  }

  const handlePrint = () => {
    if (!query.data) return
    printBusinessReport(query.data, buildReportMeta())
  }

  const handleExportExcel = () => {
    if (!query.data) return
    exportBusinessExcel(query.data, buildReportMeta())
    toast.success('Excel report downloaded with auto-sized columns')
  }

  const handleExportCsv = () => {
    if (!query.data) return
    exportBusinessCsv(query.data, buildReportMeta())
    toast.success('CSV report downloaded with business details')
  }

  const data = query.data
  const columns: Column<Record<string, unknown>>[] = (data?.columns ?? []).map((col) => ({
    key: col.key,
    header: col.label,
    cell: (row) => {
      const value = row[col.key]
      if (value === null || value === undefined || value === '') return '—'
      if (col.format === 'currency') {
        return <span className="font-mono tabular-nums">{formatCurrency(Number(value), currency)}</span>
      }
      if (col.format === 'number') {
        return <span className="font-mono tabular-nums">{Number(value).toLocaleString()}</span>
      }
      if (col.format === 'date') {
        return <span className="text-xs text-muted">{formatDateTime(String(value))}</span>
      }
      return <span>{String(value)}</span>
    },
  }))

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Reports & analytics"
        description="Accurate operational, tax, inventory, and margin reports calculated from live transactions."
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Button variant="secondary" size="sm" onClick={handlePrint} disabled={!query.data}>
              <Printer className="h-4 w-4" /> Print Report
            </Button>
            {canExport ? (
              <>
                <Button variant="secondary" size="sm" onClick={handleExportExcel} disabled={!query.data}>
                  <FileSpreadsheet className="h-4 w-4" /> Export Excel
                </Button>
                <Button size="sm" onClick={handleExportCsv} disabled={!query.data}>
                  <Download className="h-4 w-4" /> Export CSV
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <Card className="print:hidden">
        <CardContent className="flex flex-wrap items-end gap-4 p-4">
          <div className="min-w-[210px] flex-1">
            <label className="mb-1 block text-xs font-medium text-muted">Report type</label>
            <Select value={report} onChange={(e) => setReport(e.target.value as ReportKey)}>
              {availableReports.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Branch</label>
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-48">
              <option value="all">All accessible branches</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">From</label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">To</label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </div>
        </CardContent>
      </Card>

      {query.isLoading ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-xl" />
        </div>
      ) : query.isError || !data ? (
        <ErrorState
          title="Could not generate report"
          description={normalizeApiError(query.error).message}
          onRetry={() => query.refetch()}
        />
      ) : (
        <>
          {data.tax_note ? (
            <div className="flex items-center gap-2 rounded-xl border border-forest/20 bg-soft/60 px-4 py-2.5 text-xs text-forest">
              <Info className="h-4 w-4 shrink-0" />
              <span>{data.tax_note}</span>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.summary.map((card, index) => (
              <StatCard
                key={index}
                label={card.label}
                value={
                  card.format === 'currency'
                    ? formatCurrency(Number(card.value), currency)
                    : card.format === 'percent'
                      ? `${Number(card.value).toFixed(1)}%`
                      : Number(card.value).toLocaleString()
                }
                tone={index === 0 ? 'accent' : 'default'}
              />
            ))}
          </div>

          {data.chart.length > 0 ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-forest" /> {data.title}
                  </CardTitle>
                  <CardDescription>
                    {from} to {to}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.chart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E3E8E4" />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#78837C' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#78837C' }} />
                      <Tooltip />
                      <Bar dataKey="value" fill="#C91D24" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Detailed breakdown</CardTitle>
              <span className="text-xs text-muted">{data.rows.length} rows</span>
            </CardHeader>
            <CardContent className="p-0">
              <DataTable
                columns={columns}
                data={data.rows.map((row, index) => ({ ...row, __rowId: index }))}
                rowKey={(row) => String(row.__rowId)}
                emptyTitle="No records for this period"
                emptyDescription="Try widening your date range or selecting all branches."
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
