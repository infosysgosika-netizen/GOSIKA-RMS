import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { CreditCard, Eye, Printer, ReceiptText, ShoppingCart } from 'lucide-react'
import { toast } from 'sonner'
import {
  PageHeader,
  Card,
  CardContent,
  Badge,
  Button,
  Skeleton,
  Input,
  FormField,
} from '@/components/ui'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getData, postData, normalizeApiError } from '@/lib/api/client'
import { printThermalReceipt } from '@/lib/thermal-print'
import { useAuthStore } from '@/stores/auth-store'

interface SalesDoc {
  id: number
  document_no: string
  source_type: string
  tax_mode: string
  subtotal: number | string
  discount_amount: number | string
  taxable_amount: number | string
  tax_amount: number | string
  total_amount: number | string
  paid_amount: number | string
  due_amount: number | string
  change_due: number | string
  payment_status: 'paid' | 'partial' | 'unpaid' | string
  finalized_at?: string
  created_at?: string
  lines?: Array<{
    id: number
    product_name: string
    variant_name?: string | null
    quantity: number | string
    unit_price: number | string
    tax_rate?: number | string
    tax_amount: number | string
    line_total: number | string
  }>
  payments?: Array<{
    id: number
    method: string
    amount: number | string
    reference?: string | null
    paid_at?: string
  }>
}

export default function SalesRegisterPage() {
  const queryClient = useQueryClient()
  const tenantName = useAuthStore((s) => s.user?.tenant?.name ?? 'GOSIKA Business')
  const cashierName = useAuthStore((s) => s.user?.name ?? 'Cashier')
  const [viewDocId, setViewDocId] = useState<number | null>(null)
  const [payDoc, setPayDoc] = useState<SalesDoc | null>(null)
  const [payMethod, setPayMethod] = useState('cash')
  const [payAmount, setPayAmount] = useState('')
  const [payRef, setPayRef] = useState('')

  const query = useQuery({
    queryKey: ['sales', 'register'],
    queryFn: () => getData<{ data: SalesDoc[] }>('/sales').then((r) => r.data ?? []),
  })

  const detailQuery = useQuery({
    queryKey: ['sales', 'detail', viewDocId],
    queryFn: () => getData<SalesDoc>(`/sales/${viewDocId}`),
    enabled: Boolean(viewDocId),
  })

  const payMutation = useMutation({
    mutationFn: () =>
      postData<SalesDoc>(`/sales/${payDoc?.id}/payments`, {
        method: payMethod,
        amount: Number(payAmount),
        reference: payRef.trim() || undefined,
      }),
    onSuccess: (updated) => {
      toast.success(`Payment recorded for ${updated.document_no}.`)
      setPayDoc(null)
      setPayAmount('')
      setPayRef('')
      queryClient.invalidateQueries({ queryKey: ['sales'] })
    },
    onError: (err) => toast.error(normalizeApiError(err).message),
  })

  const rows = query.data ?? []

  const openPayDialog = (doc: SalesDoc) => {
    setPayDoc(doc)
    setPayMethod('cash')
    setPayAmount(Number(doc.due_amount).toFixed(2))
    setPayRef('')
  }

  const handlePrintBill = () => {
    const doc = detailQuery.data
    if (!doc) return
    printThermalReceipt({
      businessName: tenantName,
      documentNo: doc.document_no,
      dateText: doc.finalized_at
        ? new Date(doc.finalized_at).toLocaleDateString('en-CA')
        : new Date().toLocaleDateString('en-CA'),
      cashierName,
      paymentStatus: doc.payment_status,
      taxMode: doc.tax_mode,
      showTax: true,
      paperSize: '80mm',
      footer: 'Thank you for your business.',
      lines: (doc.lines ?? []).map((line) => ({
        name: line.product_name + (line.variant_name ? ` (${line.variant_name})` : ''),
        quantity: Number(line.quantity),
        unitPrice: Number(line.unit_price),
        lineTotal: Number(line.line_total),
      })),
      subtotal: Number(doc.subtotal ?? doc.taxable_amount),
      discountAmount: Number(doc.discount_amount ?? 0),
      taxableAmount: Number(doc.taxable_amount),
      taxAmount: Number(doc.tax_amount),
      taxRate: (() => {
        const rates = Array.from(
          new Set((doc.lines ?? []).map((l) => Number(l.tax_rate ?? 0)).filter((r) => r > 0)),
        )
        return rates.length === 1 ? rates[0] : undefined
      })(),
      totalAmount: Number(doc.total_amount),
      paidAmount: Number(doc.paid_amount),
      dueAmount: Number(doc.due_amount),
      changeDue: Number(doc.paid_amount) - Number(doc.total_amount),
      payments: (doc.payments ?? []).map((p) => ({
        label: p.method,
        amount: Number(p.amount),
      })),
    })
  }

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Sales & Billing"
        title="Sales Register"
        description="View finalized bills, print invoices, and collect pending payments."
        actions={
          <Link
            to="/pos/retail"
            className="inline-flex items-center rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <ShoppingCart className="mr-2 h-4 w-4" />
            Open Retail POS
          </Link>
        }
      />

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {query.isLoading ? (
            <div className="p-6 space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500 space-y-2">
              <ReceiptText className="mx-auto h-8 w-8 text-slate-300" />
              <p>No finalized sales documents yet.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Document #</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Tax Mode</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Due</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((doc) => {
                  const due = Number(doc.due_amount ?? 0)
                  const isPaid = doc.payment_status === 'paid' && due <= 0
                  const handlePrintBill = () => {
    const doc = detailQuery.data
    if (!doc) return
    printThermalReceipt({
      businessName: tenantName,
      documentNo: doc.document_no,
      dateText: doc.finalized_at
        ? new Date(doc.finalized_at).toLocaleDateString('en-CA')
        : new Date().toLocaleDateString('en-CA'),
      cashierName,
      paymentStatus: doc.payment_status,
      taxMode: doc.tax_mode,
      showTax: true,
      paperSize: '80mm',
      footer: 'Thank you for your business.',
      lines: (doc.lines ?? []).map((line) => ({
        name: line.product_name + (line.variant_name ? ` (${line.variant_name})` : ''),
        quantity: Number(line.quantity),
        unitPrice: Number(line.unit_price),
        lineTotal: Number(line.line_total),
      })),
      subtotal: Number(doc.subtotal ?? doc.taxable_amount),
      discountAmount: Number(doc.discount_amount ?? 0),
      taxableAmount: Number(doc.taxable_amount),
      taxAmount: Number(doc.tax_amount),
      taxRate: (() => {
        const rates = Array.from(
          new Set((doc.lines ?? []).map((l) => Number(l.tax_rate ?? 0)).filter((r) => r > 0)),
        )
        return rates.length === 1 ? rates[0] : undefined
      })(),
      totalAmount: Number(doc.total_amount),
      paidAmount: Number(doc.paid_amount),
      dueAmount: Number(doc.due_amount),
      changeDue: Number(doc.paid_amount) - Number(doc.total_amount),
      payments: (doc.payments ?? []).map((p) => ({
        label: p.method,
        amount: Number(p.amount),
      })),
    })
  }

  return (
                    <tr key={doc.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{doc.document_no}</td>
                      <td className="px-4 py-3 capitalize text-slate-600">
                        {String(doc.source_type).replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600">{doc.tax_mode}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        NPR {Number(doc.total_amount).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        NPR {Number(doc.paid_amount).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700">
                        NPR {due.toFixed(2)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={isPaid ? 'success' : due > 0 ? 'warning' : 'neutral'}>
                          {doc.payment_status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setViewDocId(doc.id)}
                          >
                            <Eye className="h-3.5 w-3.5 mr-1" />
                            Bill
                          </Button>
                          {!isPaid && (
                            <Button size="sm" onClick={() => openPayDialog(doc)}>
                              <CreditCard className="h-3.5 w-3.5 mr-1" />
                              Pay
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* View & Print Bill Dialog */}
      <Dialog open={Boolean(viewDocId)} onOpenChange={(open) => !open && setViewDocId(null)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Invoice / Bill Preview</DialogTitle>
            <DialogDescription>
              {detailQuery.data?.document_no ?? 'Loading bill details...'}
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading || !detailQuery.data ? (
            <div className="space-y-2 py-4">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 print:border-0">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{tenantName}</h3>
                  <p className="text-xs text-slate-500">Tax Mode: {detailQuery.data.tax_mode}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-bold text-slate-900">
                    {detailQuery.data.document_no}
                  </p>
                  <p className="text-xs text-slate-500">
                    {detailQuery.data.finalized_at
                      ? new Date(detailQuery.data.finalized_at).toLocaleString()
                      : ''}
                  </p>
                  <Badge
                    variant={detailQuery.data.payment_status === 'paid' ? 'success' : 'warning'}
                    className="mt-1"
                  >
                    {detailQuery.data.payment_status}
                  </Badge>
                </div>
              </div>

              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 text-left text-slate-500">
                  <tr>
                    <th className="py-2">Item</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Price</th>
                    <th className="py-2 text-right">VAT</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(detailQuery.data.lines ?? []).map((line) => (
                    <tr key={line.id}>
                      <td className="py-2 font-medium text-slate-800">
                        {line.product_name}
                        {line.variant_name ? ` (${line.variant_name})` : ''}
                      </td>
                      <td className="py-2 text-right">{Number(line.quantity)}</td>
                      <td className="py-2 text-right">NPR {Number(line.unit_price).toFixed(2)}</td>
                      <td className="py-2 text-right">
                        {detailQuery.data?.tax_mode === 'inclusive' ? (
                          <>
                            NPR {Number(line.tax_amount).toFixed(2)}
                            {Number(line.tax_rate ?? 0) > 0 ? (
                              <span className="ml-1 text-[10px] text-slate-500">
                                ({Number(line.tax_rate)}% incl.)
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2 text-right font-semibold">
                        NPR {Number(line.line_total).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="ml-auto max-w-xs space-y-1 border-t border-slate-200 pt-3 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Taxable Subtotal</span>
                  <span>NPR {Number(detailQuery.data.taxable_amount).toFixed(2)}</span>
                </div>
                {detailQuery.data.tax_mode === 'inclusive' ? (
                  <div className="flex justify-between text-slate-600">
                    <span>
                      {(() => {
                        const rates = Array.from(
                          new Set(
                            (detailQuery.data.lines ?? [])
                              .map((l) => Number(l.tax_rate ?? 0))
                              .filter((r) => r > 0),
                          ),
                        )
                        const rateText = rates.length === 1 ? `${rates[0]}% ` : ''
                        return `VAT (${rateText}included)`
                      })()}
                    </span>
                    <span>NPR {Number(detailQuery.data.tax_amount).toFixed(2)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-1 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span>NPR {Number(detailQuery.data.total_amount).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Paid</span>
                  <span>NPR {Number(detailQuery.data.paid_amount).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-amber-700 font-medium">
                  <span>Balance Due</span>
                  <span>NPR {Number(detailQuery.data.due_amount).toFixed(2)}</span>
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            {detailQuery.data && Number(detailQuery.data.due_amount) > 0 && (
              <Button
                variant="primary"
                onClick={() => {
                  const doc = detailQuery.data!
                  setViewDocId(null)
                  openPayDialog(doc)
                }}
              >
                <CreditCard className="h-4 w-4 mr-1.5" />
                Pay Balance
              </Button>
            )}
            <Button variant="secondary" onClick={handlePrintBill}>
              <Printer className="h-4 w-4 mr-1.5" />
              Print Thermal Bill
            </Button>
            <Button variant="outline" onClick={() => setViewDocId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Record Payment Dialog */}
      <Dialog open={Boolean(payDoc)} onOpenChange={(open) => !open && setPayDoc(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>
              {payDoc
                ? `${payDoc.document_no} · Balance Due: NPR ${Number(payDoc.due_amount).toFixed(2)}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              payMutation.mutate()
            }}
          >
            <FormField label="Payment Method" required>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="cash">Cash</option>
                <option value="esewa">eSewa</option>
                <option value="card">Card</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </FormField>
            <FormField label="Amount (NPR)" required>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Reference (optional)">
              <Input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="Transaction / Receipt ref"
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setPayDoc(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={payMutation.isPending}>
                Confirm Payment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
