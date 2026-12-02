import type { PaginationMeta, Payment } from '@/types'

export type PaymentMethod = Payment['method']
export type PaymentStatus = Payment['status']

export const PAYMENT_METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'esewa', label: 'eSewa' },
  { value: 'khalti', label: 'Khalti' },
  { value: 'fonepay', label: 'Fonepay' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'other', label: 'Other' },
]

export function paymentMethodLabel(method: string | null | undefined): string {
  return PAYMENT_METHODS.find((item) => item.value === method)?.label ?? 'Other'
}

export interface PaymentRow extends Payment {
  refunded_amount?: number
  order_total?: number
  notes?: string | null
}

export interface PaymentSummary {
  collected_today?: number
  collected?: number
  total_collected?: number
  pending?: number
  pending_amount?: number
  refunded?: number
  refunded_amount?: number
  [key: string]: unknown
}

export interface PaymentListMeta extends PaginationMeta {
  summary?: PaymentSummary
}

export interface PaymentListResult {
  data: PaymentRow[]
  meta?: PaymentListMeta
  summary?: PaymentSummary
}

export interface RefundPayload {
  amount: number
  reason: string
}

export interface RefundResponse {
  payment?: PaymentRow
  refund?: Record<string, unknown>
  message?: string
}

export interface CashierShift {
  id: number
  shift_number?: string | null
  branch?: { id: number; name: string } | null
  cashier?: { id: number; name: string } | null
  opened_by?: { id: number; name: string } | string | null
  opened_at: string
  closed_at: string | null
  opening_float: number
  cash_sales?: number
  card_sales?: number
  total_sales?: number
  expected_closing?: number
  cash_counted?: number
  counted_cash?: number
  closing_count?: number
  variance?: number
  status: 'open' | 'closed'
  notes?: string | null
}

export interface ShiftListSummary {
  collected_today?: number
  cash_sales?: number
  card_sales?: number
  [key: string]: unknown
}

export interface ShiftListMeta extends PaginationMeta {
  summary?: ShiftListSummary
}

export interface ShiftListResult {
  data: CashierShift[]
  meta?: ShiftListMeta
  summary?: ShiftListSummary
}
