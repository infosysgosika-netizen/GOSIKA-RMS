import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Barcode, Minus, Package, Plus, Printer, Search, ShoppingCart, Smartphone, Trash2 } from 'lucide-react'
import { Button, Card, CardContent, Input, Badge } from '@/components/ui'
import { MobileScannerPairingDialog } from '../components/MobileScannerPairingDialog'
import { mobileScannerApi, type PosSessionState } from '../mobile-scanner-api'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getPaginated, postData, getData, normalizeApiError } from '@/lib/api/client'
import { printThermalReceipt } from '@/lib/thermal-print'
import { useAuthStore } from '@/stores/auth-store'
import { toast } from 'sonner'

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  esewa: 'eSewa',
  khalti: 'Khalti',
  fonepay: 'FonePay',
  card: 'Card',
  bank: 'Bank Transfer',
  bank_transfer: 'Bank Transfer',
}

interface WorkspaceSettings {
  restaurant?: { name?: string; phone?: string; address?: string }
  receipt?: { header?: string; footer?: string; show_tax?: boolean; paper_size?: string }
  tax?: { tax_inclusive?: boolean }
  qr?: { payment_options?: string[] }
}

interface CartItem {
  key: string
  product_id: number
  product_variant_id?: number | null
  name: string
  sku?: string | null
  image_url?: string | null
  unit_price: number
  tax_rate: number
  quantity: number
}

interface RetailProduct {
  id: number
  name: string
  sku?: string | null
  barcode?: string | null
  image_url?: string | null
  price: number
  tax_rate?: number
}

export default function RetailPosPage() {
  const tenantName = useAuthStore((s) => s.user?.tenant?.name ?? 'GOSIKA Business')
  const cashierName = useAuthStore((s) => s.user?.name ?? 'Cashier')
  const [barcode, setBarcode] = useState('')
  const [search, setSearch] = useState('')
  const [taxMode, setTaxMode] = useState<'exclusive' | 'inclusive'>('exclusive')
  const [paymentMethod, setPaymentMethod] = useState<string>('cash')
  const [payLater, setPayLater] = useState(false)
  const [cart, setCart] = useState<CartItem[]>([])
  const [receiptDoc, setReceiptDoc] = useState<any | null>(null)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [posSession, setPosSession] = useState<PosSessionState | null>(null)

  const sessionQuery = useQuery({
    queryKey: ['mobile-scanner', 'desktop-session'],
    queryFn: () => mobileScannerApi.openSession('Counter 01'),
    staleTime: 60_000,
  })

  useEffect(() => {
    if (sessionQuery.data) {
      setPosSession(sessionQuery.data)
    }
  }, [sessionQuery.data])

  const remoteCartQuery = useQuery({
    queryKey: ['mobile-scanner', 'desktop-cart', posSession?.id],
    queryFn: () => mobileScannerApi.getCart(posSession!.id),
    enabled: Boolean(posSession?.id),
    refetchInterval: posSession?.id ? 2500 : false,
  })

  useEffect(() => {
    const remote = remoteCartQuery.data
    if (!remote || remote.items.length === 0) return
    setCart(
      remote.items.map((item) => ({
        key: `${item.product_id}:${item.product_variant_id ?? 0}`,
        product_id: item.product_id,
        product_variant_id: item.product_variant_id,
        name: item.variant_name ? `${item.product_name} (${item.variant_name})` : item.product_name,
        sku: item.sku,
        image_url: item.image_url,
        unit_price: Number(item.unit_price),
        tax_rate: Number(item.tax_rate ?? 0),
        quantity: Number(item.quantity),
      })),
    )
  }, [remoteCartQuery.data?.cart_version])

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => getData<WorkspaceSettings>('/settings'),
    staleTime: 60_000,
  })

  const configuredMethods = settingsQuery.data?.qr?.payment_options?.length
    ? settingsQuery.data.qr.payment_options
    : ['cash']

  useEffect(() => {
    if (settingsQuery.data?.tax?.tax_inclusive !== undefined) {
      setTaxMode(settingsQuery.data.tax.tax_inclusive ? 'inclusive' : 'exclusive')
    }
  }, [settingsQuery.data?.tax?.tax_inclusive])

  useEffect(() => {
    if (!configuredMethods.includes(paymentMethod)) {
      setPaymentMethod(configuredMethods[0] ?? 'cash')
    }
  }, [configuredMethods, paymentMethod])

  const productsQuery = useQuery({
    queryKey: ['retail-pos', 'products', search],
    queryFn: () =>
      getPaginated<RetailProduct>('/products', {
        search: search || undefined,
        per_page: 36,
      }).then((r) => r.data ?? []),
  })

  const addItemToCart = (item: Omit<CartItem, 'key' | 'quantity'>) => {
    const key = `${item.product_id}:${item.product_variant_id ?? 0}`
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key)
      if (existing) {
        return prev.map((c) => (c.key === key ? { ...c, quantity: c.quantity + 1 } : c))
      }
      return [...prev, { ...item, key, quantity: 1 }]
    })
  }

  const barcodeMutation = useMutation({
    mutationFn: (code: string) =>
      getData<any>('/catalog/barcode-lookup', { barcode: code }),
    onSuccess: (res) => {
      const p = res.product
      const v = res.variant
      addItemToCart({
        product_id: p.id,
        product_variant_id: v?.id ?? null,
        name: v ? `${p.name} (${v.name})` : p.name,
        sku: v?.sku ?? p.sku,
        image_url: p.image_url ?? null,
        unit_price: Number(v?.price ?? p.price),
        tax_rate: Number(p.tax_rate ?? 0),
      })
      setBarcode('')
      toast.success(`Added ${p.name}`)
    },
    onError: () => {
      toast.error('Barcode not found.')
    },
  })

  const totals = cart.reduce(
    (acc, item) => {
      const line = item.unit_price * item.quantity
      const rate = item.tax_rate / 100
      if (taxMode === 'inclusive' && rate > 0) {
        const taxable = line / (1 + rate)
        acc.subtotal += taxable
        acc.tax += line - taxable
        acc.total += line
      } else {
        acc.subtotal += line
        acc.total += line
      }
      return acc
    },
    { subtotal: 0, tax: 0, total: 0 },
  )

  const checkoutMutation = useMutation({
    mutationFn: () =>
      postData<any>('/sales/checkout', {
        source_type: 'retail_pos',
        idempotency_key: `rpos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tax_mode: taxMode,
        allow_credit: payLater,
        items: cart.map((c) => ({
          product_id: c.product_id,
          product_variant_id: c.product_variant_id ?? undefined,
          quantity: c.quantity,
        })),
        payments: payLater
          ? []
          : [{ method: paymentMethod, amount: Number(totals.total.toFixed(2)) }],
      }),
    onSuccess: (res) => {
      toast.success(
        `${payLater ? 'Unpaid bill created' : 'Sale finalized'}: ${res?.document_no ?? 'Invoice created'}`,
      )
      setReceiptDoc(res)
      setCart([])
      setPayLater(false)
    },
    onError: (err) => {
      toast.error(normalizeApiError(err).message)
    },
  })

  const handlePrintReceipt = () => {
    if (!receiptDoc) return
    printThermalReceipt({
      businessName:
        settingsQuery.data?.receipt?.header || settingsQuery.data?.restaurant?.name || tenantName,
      address: settingsQuery.data?.restaurant?.address,
      phone: settingsQuery.data?.restaurant?.phone,
      documentNo: receiptDoc.document_no,
      dateText: receiptDoc.finalized_at
        ? new Date(receiptDoc.finalized_at).toLocaleDateString('en-CA')
        : new Date().toLocaleDateString('en-CA'),
      cashierName,
      paymentStatus: receiptDoc.payment_status ?? 'paid',
      taxMode: receiptDoc.tax_mode,
      showTax: settingsQuery.data?.receipt?.show_tax !== false,
      paperSize: settingsQuery.data?.receipt?.paper_size ?? '80mm',
      footer:
        settingsQuery.data?.receipt?.footer &&
        settingsQuery.data.receipt.footer !== 'Thank you for dining with us.'
          ? settingsQuery.data.receipt.footer
          : 'Thank you for your business.',
      lines: (receiptDoc.lines ?? []).map((line: any) => ({
        name: line.product_name + (line.variant_name ? ` (${line.variant_name})` : ''),
        quantity: Number(line.quantity),
        unitPrice: Number(line.unit_price ?? 0),
        lineTotal: Number(line.line_total),
      })),
      subtotal: Number(receiptDoc.subtotal ?? receiptDoc.taxable_amount ?? 0),
      discountAmount: Number(receiptDoc.discount_amount ?? 0),
      taxableAmount: Number(receiptDoc.taxable_amount ?? 0),
      taxAmount: Number(receiptDoc.tax_amount ?? 0),
      taxRate: (() => {
        const rates = Array.from(
          new Set((receiptDoc.lines ?? []).map((l: any) => Number(l.tax_rate ?? 0)).filter((r: number) => r > 0)),
        )
        return rates.length === 1 ? Number(rates[0]) : undefined
      })(),
      totalAmount: Number(receiptDoc.total_amount ?? 0),
      paidAmount: Number(receiptDoc.paid_amount ?? 0),
      dueAmount: Number(receiptDoc.due_amount ?? 0),
      changeDue: Number(receiptDoc.paid_amount ?? 0) - Number(receiptDoc.total_amount ?? 0),
      payments: (receiptDoc.payments ?? []).map((p: any) => ({
        label: PAYMENT_METHOD_LABELS[p.method] ?? p.method,
        amount: Number(p.amount),
      })),
    })
  }

  const products = productsQuery.data ?? []

  return (
    <div className="grid h-[calc(100vh-4rem)] grid-cols-1 gap-4 p-4 lg:grid-cols-12 bg-slate-50">
      {/* Left Catalog & Barcode */}
      <div className="flex flex-col gap-3 lg:col-span-8 overflow-hidden">
        <div className="grid gap-3 sm:grid-cols-2">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (barcode.trim()) barcodeMutation.mutate(barcode.trim())
            }}
          >
            <div className="relative flex-1">
              <Barcode className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Scan barcode & press Enter..."
                className="pl-9 bg-white"
              />
            </div>
            <Button type="submit" disabled={barcodeMutation.isPending}>
              Add
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setScannerOpen(true)}
              disabled={!posSession}
            >
              <Smartphone className="h-4 w-4 text-blue-600" /> Connect Mobile Scanner
            </Button>
          </form>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name or SKU..."
              className="pl-9 bg-white"
            />
          </div>
        </div>

        <div className="grid gap-3 overflow-y-auto pr-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {products.map((p) => (
            <Card
              key={p.id}
              onClick={() =>
                addItemToCart({
                  product_id: p.id,
                  name: p.name,
                  sku: p.sku,
                  image_url: p.image_url,
                  unit_price: Number(p.price),
                  tax_rate: Number(p.tax_rate ?? 0),
                })
              }
              className="cursor-pointer overflow-hidden transition-all hover:border-blue-500 hover:shadow-sm bg-white"
            >
              <div className="relative aspect-[4/3] w-full bg-slate-100 flex items-center justify-center overflow-hidden">
                {p.image_url ? (
                  <img
                    src={p.image_url}
                    alt={p.name}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <Package className="h-8 w-8 text-slate-300" />
                )}
                {Number(p.tax_rate ?? 0) > 0 && (
                  <Badge
                    variant="info"
                    className="absolute right-2 top-2 text-[10px] bg-white/95"
                  >
                    VAT {Number(p.tax_rate)}%
                  </Badge>
                )}
              </div>
              <CardContent className="p-3 space-y-1">
                <p className="font-semibold text-sm text-slate-900 truncate">{p.name}</p>
                {p.sku && <p className="text-[11px] text-slate-500 truncate">{p.sku}</p>}
                <p className="font-bold text-blue-600 text-sm pt-0.5">
                  NPR {Number(p.price).toFixed(2)}
                </p>
              </CardContent>
            </Card>
          ))}
          {!productsQuery.isLoading && products.length === 0 && (
            <div className="col-span-full py-12 text-center text-sm text-slate-500">
              No products match your search.
            </div>
          )}
        </div>
      </div>

      {/* Right Cart & Checkout */}
      <Card className="flex flex-col lg:col-span-4 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <ShoppingCart className="h-4 w-4 text-blue-600" />
            Retail Cart ({cart.reduce((s, i) => s + i.quantity, 0)})
          </div>
          <Button variant="ghost" size="sm" onClick={() => setCart([])} disabled={cart.length === 0}>
            Clear
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-4">
          {cart.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Scan a barcode or select a product to start a sale.
            </div>
          ) : (
            cart.map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-2 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-10 w-10 shrink-0 rounded-md bg-slate-100 overflow-hidden flex items-center justify-center">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Package className="h-4 w-4 text-slate-300" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      NPR {item.unit_price.toFixed(2)} × {item.quantity}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-7 w-7"
                    onClick={() =>
                      setCart((prev) =>
                        prev
                          .map((c) => (c.key === item.key ? { ...c, quantity: c.quantity - 1 } : c))
                          .filter((c) => c.quantity > 0),
                      )
                    }
                  >
                    <Minus className="h-3 w-3" />
                  </Button>
                  <span className="w-6 text-center text-xs font-medium">{item.quantity}</span>
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-7 w-7"
                    onClick={() =>
                      setCart((prev) =>
                        prev.map((c) => (c.key === item.key ? { ...c, quantity: c.quantity + 1 } : c)),
                      )
                    }
                  >
                    <Plus className="h-3 w-3" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-red-500"
                    onClick={() => setCart((prev) => prev.filter((c) => c.key !== item.key))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="border-t border-slate-200 p-4 space-y-3 bg-slate-50/70">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={taxMode}
              onChange={(e) => setTaxMode(e.target.value as 'exclusive' | 'inclusive')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="exclusive">Tax Exclusive</option>
              <option value="inclusive">Tax Inclusive</option>
            </select>
            <select
              value={paymentMethod}
              disabled={payLater}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:opacity-50"
            >
              {configuredMethods.map((method) => (
                <option key={method} value={method}>
                  {PAYMENT_METHOD_LABELS[method] ?? method.replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={payLater}
              onChange={(e) => setPayLater(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            <span>Create as unpaid / credit bill (collect payment in Sales Register)</span>
          </label>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Taxable Subtotal</span>
              <span>NPR {totals.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>
                {(() => {
                  if (taxMode !== 'inclusive') return 'VAT (Excluded)'
                  const rates = Array.from(
                    new Set(cart.map((c) => Number(c.tax_rate ?? 0)).filter((r) => r > 0)),
                  )
                  const rateText = rates.length === 1 ? `${rates[0]}% ` : ''
                  return `VAT (${rateText}incl.)`
                })()}
              </span>
              <span>NPR {totals.tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-slate-900 pt-1 border-t border-slate-200">
              <span>Grand Total</span>
              <span>NPR {totals.total.toFixed(2)}</span>
            </div>
          </div>
          <Button
            className="w-full"
            disabled={cart.length === 0 || checkoutMutation.isPending}
            onClick={() => checkoutMutation.mutate()}
          >
            {checkoutMutation.isPending
              ? 'Processing...'
              : payLater
                ? 'Save Unpaid Bill'
                : 'Complete Sale'}
          </Button>
        </div>
      </Card>

      {/* Post-sale Printable Receipt Dialog */}
      <Dialog open={Boolean(receiptDoc)} onOpenChange={(open) => !open && setReceiptDoc(null)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Sale Receipt</DialogTitle>
            <DialogDescription>
              {receiptDoc?.document_no} · {receiptDoc?.payment_status === 'paid' ? 'Paid in full' : 'Payment pending'}
            </DialogDescription>
          </DialogHeader>

          {receiptDoc ? (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-xs print:border-0">
              <div className="border-b border-dashed border-slate-300 pb-3 text-center">
                <p className="text-base font-bold text-slate-900">
                  {settingsQuery.data?.receipt?.header || settingsQuery.data?.restaurant?.name || tenantName}
                </p>
                {settingsQuery.data?.restaurant?.address ? (
                  <p className="text-slate-500">{settingsQuery.data.restaurant.address}</p>
                ) : null}
                {settingsQuery.data?.restaurant?.phone ? (
                  <p className="text-slate-500">{settingsQuery.data.restaurant.phone}</p>
                ) : null}
                <p className="mt-1 font-mono font-semibold text-slate-800">
                  {receiptDoc.document_no}
                </p>
                <p className="text-slate-500">
                  {receiptDoc.finalized_at
                    ? new Date(receiptDoc.finalized_at).toLocaleString()
                    : new Date().toLocaleString()}
                </p>
              </div>

              <table className="w-full">
                <thead className="border-b border-slate-200 text-left text-slate-500">
                  <tr>
                    <th className="py-1.5">Item</th>
                    <th className="py-1.5 text-right">Qty</th>
                    <th className="py-1.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(receiptDoc.lines ?? []).map((line: any) => (
                    <tr key={line.id}>
                      <td className="py-1.5 font-medium text-slate-800">
                        {line.product_name}
                        {line.variant_name ? ` (${line.variant_name})` : ''}
                      </td>
                      <td className="py-1.5 text-right">{Number(line.quantity)}</td>
                      <td className="py-1.5 text-right font-semibold">
                        NPR {Number(line.line_total).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="space-y-1 border-t border-dashed border-slate-300 pt-2">
                <div className="flex justify-between text-slate-600">
                  <span>Taxable Subtotal</span>
                  <span>NPR {Number(receiptDoc.taxable_amount ?? 0).toFixed(2)}</span>
                </div>
                {settingsQuery.data?.receipt?.show_tax !== false && receiptDoc.tax_mode === 'inclusive' ? (
                  <div className="flex justify-between text-slate-600">
                    <span>
                      {(() => {
                        const rates = Array.from(
                          new Set(
                            (receiptDoc.lines ?? [])
                              .map((l: any) => Number(l.tax_rate ?? 0))
                              .filter((r: number) => r > 0),
                          ),
                        )
                        const rateText = rates.length === 1 ? `${rates[0]}% ` : ''
                        return receiptDoc.tax_mode === 'inclusive'
                          ? `VAT (${rateText}incl.)`
                          : `VAT (${rateText}excl.)`
                      })()}
                    </span>
                    <span>NPR {Number(receiptDoc.tax_amount ?? 0).toFixed(2)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold text-slate-900">
                  <span>Grand Total</span>
                  <span>NPR {Number(receiptDoc.total_amount ?? 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Paid</span>
                  <span>NPR {Number(receiptDoc.paid_amount ?? 0).toFixed(2)}</span>
                </div>
                {Number(receiptDoc.due_amount ?? 0) > 0 ? (
                  <div className="flex justify-between text-amber-700 font-medium">
                    <span>Balance Due</span>
                    <span>NPR {Number(receiptDoc.due_amount).toFixed(2)}</span>
                  </div>
                ) : null}
              </div>

              {(receiptDoc.payments ?? []).length > 0 ? (
                <div className="border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                  Payment:{' '}
                  {(receiptDoc.payments ?? [])
                    .map(
                      (p: any) =>
                        `${PAYMENT_METHOD_LABELS[p.method] ?? p.method} (NPR ${Number(p.amount).toFixed(2)})`,
                    )
                    .join(', ')}
                </div>
              ) : null}

              <p className="pt-2 text-center text-[11px] text-slate-500">
                {settingsQuery.data?.receipt?.footer &&
                settingsQuery.data.receipt.footer !== 'Thank you for dining with us.'
                  ? settingsQuery.data.receipt.footer
                  : 'Thank you for your business!'}
              </p>
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="secondary" onClick={handlePrintReceipt}>
              <Printer className="mr-1.5 h-4 w-4" />
              Print Thermal Receipt ({settingsQuery.data?.receipt?.paper_size ?? '80mm'})
            </Button>
            <Button onClick={() => setReceiptDoc(null)}>New Sale</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MobileScannerPairingDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        session={posSession}
        onSessionRefresh={() => {
          sessionQuery.refetch()
          remoteCartQuery.refetch()
        }}
      />
    </div>
  )
}
