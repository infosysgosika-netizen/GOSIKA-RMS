import { StatusBadge } from '@/components/ui/status-badge'
import { cn, formatCurrency, formatDate, formatDateTime, titleCase } from '@/lib/utils'
import type { BillingInvoiceDetail } from '@/modules/subscriptions/types'

export interface PrintableInvoiceDocumentProps {
  invoice: BillingInvoiceDetail
  className?: string
}

export function PrintableInvoiceDocument({ invoice, className }: PrintableInvoiceDocumentProps) {
  const isPaid =
    invoice.payment_status?.toLowerCase() === 'paid' || invoice.status?.toLowerCase() === 'paid'
  const currency = invoice.currency || 'NPR'
  const issuerName = invoice.issuer?.name || 'GOSIKA RMS'

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: A4;
            margin: 12mm;
          }
          body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          aside,
          nav,
          header,
          .no-print,
          [data-print-hide] {
            display: none !important;
          }
          main {
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
          }
          .printable-invoice {
            box-shadow: none !important;
            border: none !important;
            max-width: 100% !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }
        }
      `}</style>

      <div
        className={cn(
          'printable-invoice relative mx-auto w-full max-w-[210mm] rounded-xl border border-line bg-white p-6 text-[#141715] shadow-sm sm:p-10',
          className,
        )}
      >
        {/* PAID Stamp */}
        {isPaid ? (
          <div
            aria-label="Paid"
            className="pointer-events-none absolute right-8 top-28 rotate-[-12deg] rounded-lg border-4 border-[#177245]/35 px-4 py-1.5 text-center sm:right-12 sm:top-24"
          >
            <span className="block text-xl font-extrabold tracking-[0.2em] text-[#177245]/60">
              PAID
            </span>
            {invoice.paid_at ? (
              <span className="block text-[10px] font-semibold text-[#177245]/60">
                {formatDate(invoice.paid_at)}
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Header */}
        <div className="flex flex-col justify-between gap-6 border-b border-[#E5E7EB] pb-6 sm:flex-row sm:items-start">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              {invoice.issuer?.logo_url ? (
                <img
                  src={invoice.issuer.logo_url}
                  alt={issuerName}
                  className="h-10 w-auto object-contain"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-forest text-sm font-bold text-white">
                  GR
                </div>
              )}
              <div>
                <h1 className="text-lg font-bold tracking-tight text-[#141715]">{issuerName}</h1>
                {invoice.issuer?.legal_name && invoice.issuer.legal_name !== issuerName ? (
                  <p className="text-xs text-[#6B7280]">{invoice.issuer.legal_name}</p>
                ) : null}
              </div>
            </div>

            <div className="space-y-0.5 text-xs text-[#4B5563]">
              {invoice.issuer?.address ? <p>{invoice.issuer.address}</p> : null}
              {invoice.issuer?.city || invoice.issuer?.country ? (
                <p>{[invoice.issuer.city, invoice.issuer.country].filter(Boolean).join(', ')}</p>
              ) : null}
              {invoice.issuer?.email ? <p>{invoice.issuer.email}</p> : null}
              {invoice.issuer?.phone ? <p>{invoice.issuer.phone}</p> : null}
              {invoice.issuer?.tax_id ? <p>Tax ID / PAN: {invoice.issuer.tax_id}</p> : null}
            </div>
          </div>

          <div className="space-y-2 text-left sm:text-right">
            <div className="flex items-center gap-2.5 sm:justify-end">
              <span className="text-2xl font-bold tracking-tight text-[#141715]">
                {isPaid ? 'RECEIPT' : 'INVOICE'}
              </span>
              <StatusBadge status={invoice.payment_status || invoice.status} />
            </div>
            <p className="font-mono text-sm font-semibold text-forest">{invoice.invoice_number}</p>
            <div className="space-y-0.5 text-xs text-[#4B5563]">
              <p>
                <span className="text-[#6B7280]">Type: </span>
                <span className="font-medium text-[#141715]">{titleCase(invoice.type)}</span>
              </p>
              <p>
                <span className="text-[#6B7280]">Issued: </span>
                <span className="font-medium text-[#141715]">{formatDate(invoice.issued_at)}</span>
              </p>
              {invoice.due_at ? (
                <p>
                  <span className="text-[#6B7280]">Due Date: </span>
                  <span className="font-medium text-[#141715]">{formatDate(invoice.due_at)}</span>
                </p>
              ) : null}
              {invoice.period_start || invoice.period_end ? (
                <p>
                  <span className="text-[#6B7280]">Period: </span>
                  <span className="font-medium text-[#141715]">
                    {formatDate(invoice.period_start)} – {formatDate(invoice.period_end)}
                  </span>
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* Bill To & Plan Details */}
        <div className="grid grid-cols-1 gap-6 border-b border-[#E5E7EB] py-6 sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Bill To
            </p>
            <p className="text-sm font-semibold text-[#141715]">
              {invoice.bill_to?.name || 'Customer'}
            </p>
            {invoice.bill_to?.legal_name && invoice.bill_to.legal_name !== invoice.bill_to.name ? (
              <p className="text-xs text-[#4B5563]">{invoice.bill_to.legal_name}</p>
            ) : null}
            <div className="space-y-0.5 text-xs text-[#4B5563]">
              {invoice.bill_to?.address ? <p>{invoice.bill_to.address}</p> : null}
              {invoice.bill_to?.city || invoice.bill_to?.country ? (
                <p>{[invoice.bill_to.city, invoice.bill_to.country].filter(Boolean).join(', ')}</p>
              ) : null}
              {invoice.bill_to?.email ? <p>{invoice.bill_to.email}</p> : null}
              {invoice.bill_to?.phone ? <p>{invoice.bill_to.phone}</p> : null}
              {invoice.bill_to?.tax_id ? <p>Tax ID / PAN: {invoice.bill_to.tax_id}</p> : null}
            </div>
          </div>

          <div className="space-y-1 sm:text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Subscription Details
            </p>
            <p className="text-sm font-semibold text-[#141715]">
              {invoice.plan?.name ?? 'Custom Billing'}
            </p>
            {invoice.billing_cycle ? (
              <p className="text-xs text-[#4B5563]">
                Billing Cycle: <span className="font-medium">{titleCase(invoice.billing_cycle)}</span>
              </p>
            ) : null}
            {invoice.paid_at ? (
              <p className="text-xs text-[#177245]">
                Paid on {formatDateTime(invoice.paid_at)}
              </p>
            ) : null}
          </div>
        </div>

        {/* Itemized Table */}
        <div className="py-6">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  <th className="py-2.5 pr-4">Description</th>
                  <th className="px-3 py-2.5 text-right">Qty</th>
                  <th className="px-3 py-2.5 text-right">Unit Price</th>
                  <th className="py-2.5 pl-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {invoice.line_items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-xs text-[#6B7280]">
                      No line items recorded.
                    </td>
                  </tr>
                ) : (
                  invoice.line_items.map((item, idx) => (
                    <tr key={item.id ?? idx} className="align-top">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-[#141715]">{item.description}</p>
                        {item.period_start || item.period_end ? (
                          <p className="mt-0.5 text-xs text-[#6B7280]">
                            {formatDate(item.period_start)} – {formatDate(item.period_end)}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-[#4B5563]">
                        {item.quantity}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-[#4B5563]">
                        {formatCurrency(item.unit_price, currency)}
                      </td>
                      <td className="py-3 pl-4 text-right font-medium tabular-nums text-[#141715]">
                        {formatCurrency(item.amount, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="mt-6 flex justify-end">
            <div className="w-full max-w-xs space-y-2 border-t border-[#E5E7EB] pt-4 text-sm">
              <div className="flex items-center justify-between text-[#4B5563]">
                <span>Subtotal</span>
                <span className="font-medium tabular-nums text-[#141715]">
                  {formatCurrency(invoice.subtotal, currency)}
                </span>
              </div>

              {invoice.proration_credit > 0 ? (
                <div className="flex items-center justify-between text-[#177245]">
                  <span>Proration Credit</span>
                  <span className="font-medium tabular-nums">
                    -{formatCurrency(invoice.proration_credit, currency)}
                  </span>
                </div>
              ) : null}

              {invoice.discount_amount > 0 ? (
                <div className="flex items-center justify-between text-[#177245]">
                  <span>Discount</span>
                  <span className="font-medium tabular-nums">
                    -{formatCurrency(invoice.discount_amount, currency)}
                  </span>
                </div>
              ) : null}

              {invoice.tax_amount > 0 ? (
                <div className="flex items-center justify-between text-[#4B5563]">
                  <span>Tax</span>
                  <span className="font-medium tabular-nums text-[#141715]">
                    {formatCurrency(invoice.tax_amount, currency)}
                  </span>
                </div>
              ) : null}

              <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-2 text-base font-bold text-[#141715]">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(invoice.total, currency)}</span>
              </div>

              <div className="flex items-center justify-between text-xs text-[#4B5563]">
                <span>Amount Paid</span>
                <span className="font-medium tabular-nums text-[#177245]">
                  {formatCurrency(invoice.amount_paid, currency)}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-md bg-[#F9FAFB] px-3 py-2 text-sm font-bold text-[#141715]">
                <span>Balance Due</span>
                <span
                  className={cn(
                    'tabular-nums',
                    invoice.balance_due > 0 ? 'text-forest' : 'text-[#177245]',
                  )}
                >
                  {formatCurrency(invoice.balance_due, currency)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Payment Transactions */}
        {invoice.payments && invoice.payments.length > 0 ? (
          <div className="border-t border-[#E5E7EB] py-6">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Payment Transactions
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    <th className="py-2 pr-3">Date</th>
                    <th className="px-3 py-2">Reference</th>
                    <th className="px-3 py-2">Method</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="py-2 pl-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {invoice.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="py-2.5 pr-3 text-[#4B5563]">
                        {formatDateTime(payment.paid_at ?? payment.created_at)}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-medium text-[#141715]">
                        {payment.reference}
                      </td>
                      <td className="px-3 py-2.5 text-[#4B5563]">{titleCase(payment.method)}</td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={payment.status} />
                      </td>
                      <td className="py-2.5 pl-3 text-right font-semibold tabular-nums text-[#141715]">
                        {formatCurrency(payment.amount, payment.currency || currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* Credit Notes */}
        {invoice.credit_notes && invoice.credit_notes.length > 0 ? (
          <div className="border-t border-[#E5E7EB] py-6">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Applied Credit Notes
            </h2>
            <div className="space-y-2">
              {invoice.credit_notes.map((note) => (
                <div
                  key={note.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-[#141715]">
                      {note.credit_note_number}
                    </span>
                    {note.reason ? <span className="ml-2 text-[#6B7280]">({note.reason})</span> : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={note.status} />
                    <span className="font-semibold tabular-nums text-[#177245]">
                      {formatCurrency(note.amount, note.currency || currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Notes & Terms */}
        {invoice.notes || invoice.terms ? (
          <div className="grid grid-cols-1 gap-4 border-t border-[#E5E7EB] pt-6 text-xs text-[#4B5563] sm:grid-cols-2">
            {invoice.notes ? (
              <div>
                <p className="mb-1 font-semibold uppercase tracking-wider text-[#6B7280]">Notes</p>
                <p className="whitespace-pre-line">{invoice.notes}</p>
              </div>
            ) : null}
            {invoice.terms ? (
              <div>
                <p className="mb-1 font-semibold uppercase tracking-wider text-[#6B7280]">
                  Terms &amp; Conditions
                </p>
                <p className="whitespace-pre-line">{invoice.terms}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  )
}
