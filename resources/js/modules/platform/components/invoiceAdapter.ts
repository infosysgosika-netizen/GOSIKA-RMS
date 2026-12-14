import type { BillingInvoiceDetail } from '@/modules/subscriptions/types'
import type { PlatformInvoiceDetailResponse } from '../types'

/**
 * Normalizes platform invoice detail responses into the shape expected by PrintableInvoiceDocument.
 */
export function toPrintableInvoiceDetail(
  raw: PlatformInvoiceDetailResponse | BillingInvoiceDetail,
): BillingInvoiceDetail {
  if ('invoice_number' in raw && !('invoice' in raw)) {
    return raw
  }

  const res = raw as PlatformInvoiceDetailResponse
  const inv = res.invoice
  const invoiceNumber = inv.invoice_number || inv.number || `#${inv.id}`

  return {
    id: inv.id,
    invoice_number: invoiceNumber,
    type: inv.type || 'subscription',
    status: inv.status,
    payment_status: inv.payment_status || inv.status,
    issued_at: inv.issued_at ?? null,
    due_at: inv.due_at ?? null,
    paid_at: inv.paid_at ?? null,
    period_start: inv.period_start ?? null,
    period_end: inv.period_end ?? null,
    billing_cycle: inv.billing_cycle ?? res.subscription?.billing_cycle ?? null,
    subtotal: Number(inv.subtotal ?? 0),
    proration_credit: Number(inv.proration_credit ?? 0),
    discount_amount: Number(inv.discount_amount ?? 0),
    tax_amount: Number(inv.tax_amount ?? 0),
    total: Number(inv.total ?? 0),
    amount_paid: Number(inv.amount_paid ?? 0),
    balance_due: Number(inv.balance_due ?? 0),
    currency: inv.currency || 'NPR',
    notes: inv.notes ?? null,
    terms: inv.terms ?? null,
    issuer: {
      name: res.issuer?.name || 'GOSIKA RMS',
      legal_name: res.issuer?.legal_name ?? null,
      email: res.issuer?.email ?? null,
      phone: res.issuer?.phone ?? null,
      address: res.issuer?.address ?? null,
      city: res.issuer?.city ?? null,
      country: res.issuer?.country ?? null,
      tax_id: res.issuer?.tax_id ?? res.issuer?.tax_number ?? null,
      logo_url: res.issuer?.logo_url ?? null,
      website: res.issuer?.website ?? null,
    },
    bill_to: {
      name: res.bill_to?.name || res.bill_to?.tenant_name || 'Restaurant',
      legal_name: res.bill_to?.legal_name ?? null,
      email: res.bill_to?.email ?? null,
      phone: res.bill_to?.phone ?? null,
      address: res.bill_to?.address ?? null,
      city: res.bill_to?.city ?? null,
      country: res.bill_to?.country ?? null,
      tax_id: res.bill_to?.tax_id ?? res.bill_to?.tax_number ?? null,
    },
    plan: inv.plan
      ? inv.plan
      : res.subscription?.plan_name
        ? { id: res.subscription.id, name: res.subscription.plan_name }
        : inv.plan_name
          ? { id: 0, name: inv.plan_name }
          : null,
    line_items: (res.items ?? []).map((item, idx) => ({
      id: item.id ?? idx,
      description: item.description,
      quantity: Number(item.quantity ?? 1),
      unit_price: Number(item.unit_price ?? 0),
      amount: Number(item.amount ?? 0),
      type: item.item_type,
    })),
    payments: (res.payments ?? []).map((p) => ({
      id: p.id,
      reference: p.reference,
      transaction_id: p.transaction_id ?? p.transaction_uuid ?? null,
      invoice_id: inv.id,
      invoice_number: invoiceNumber,
      subscription_id: p.subscription_id,
      amount: Number(p.amount ?? 0),
      refunded_amount: Number(p.refunded_amount ?? 0),
      currency: p.currency || inv.currency || 'NPR',
      method: p.method,
      gateway: p.gateway ?? null,
      status: p.status,
      paid_at: p.paid_at ?? p.payment_date ?? null,
      notes: p.notes ?? null,
      created_at: p.created_at ?? p.paid_at ?? '',
    })),
    credit_notes: (res.credit_notes ?? []).map((cn) => ({
      id: cn.id,
      credit_note_number: cn.credit_note_number || cn.number || `CN-${cn.id}`,
      invoice_id: inv.id,
      invoice_number: invoiceNumber,
      amount: Number(cn.amount ?? 0),
      currency: cn.currency || inv.currency || 'NPR',
      reason: cn.reason,
      status: cn.status,
      issued_at: cn.issued_at,
    })),
    audit_logs: (res.audit_logs ?? []).map((log) => ({
      id: log.id,
      action: log.action,
      description: log.description ?? null,
      metadata: log.meta ?? log.metadata ?? null,
      created_at: log.created_at,
    })),
  }
}
