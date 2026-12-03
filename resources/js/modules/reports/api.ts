import { api, getData } from '@/lib/api/client'

export type ReportKey =
  | 'sales'
  | 'orders'
  | 'products'
  | 'categories'
  | 'branches'
  | 'cashiers'
  | 'waiters'
  | 'tax'
  | 'discounts'
  | 'payments'
  | 'inventory'
  | 'stock-movements'
  | 'wastage'
  | 'profit'

export interface ReportSummaryCard {
  label: string
  value: string | number
  format?: 'currency' | 'number' | 'percent'
}

export interface ReportPayload {
  report: ReportKey
  title: string
  tax_note: string
  summary: ReportSummaryCard[]
  chart: Array<{ label: string; value: number; secondary?: number }>
  columns: Array<{ key: string; label: string; format?: 'currency' | 'number' | 'date' | 'text' }>
  rows: Array<Record<string, unknown>>
}

export const reportsApi = {
  get: (report: ReportKey, params: { from?: string; to?: string; branch_id?: number | string }) =>
    getData<ReportPayload>(`/reports/${report}`, {
      from: params.from || undefined,
      to: params.to || undefined,
      branch_id: params.branch_id && params.branch_id !== 'all' ? params.branch_id : undefined,
    }),

  exportCsv: async (
    report: ReportKey,
    params: { from?: string; to?: string; branch_id?: number | string },
  ) => {
    const response = await api.get(`/reports/${report}/export`, {
      params: {
        from: params.from || undefined,
        to: params.to || undefined,
        branch_id: params.branch_id && params.branch_id !== 'all' ? params.branch_id : undefined,
      },
      responseType: 'blob',
    })
    const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `gosika-${report}-report.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  },
}
