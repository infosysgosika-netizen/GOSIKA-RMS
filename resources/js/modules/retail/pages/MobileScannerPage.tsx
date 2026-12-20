import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import {
  Camera,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Printer,
  QrCode,
  ShoppingCart,
  Trash2,
  Unplug,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Button, Card, CardContent, Input } from '@/components/ui'
import { printThermalReceipt } from '@/lib/thermal-print'
import { useAuthStore } from '@/stores/auth-store'
import { mobileScannerApi, type PosCartState } from '../mobile-scanner-api'

type TabMode = 'scan' | 'cart' | 'checkout' | 'receipt'

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `scan-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export default function MobileScannerPage() {
  const [searchParams] = useSearchParams()
  const tenantName = useAuthStore((s) => s.user?.tenant?.name ?? 'GOSIKA Business')
  const userName = useAuthStore((s) => s.user?.name ?? 'Cashier')

  const [pairingCode, setPairingCode] = useState('')
  const [sessionId, setSessionId] = useState<number | null>(null)
  const [pairingId, setPairingId] = useState<number | null>(null)
  const [counterName, setCounterName] = useState('Counter 01')

  const [tab, setTab] = useState<TabMode>('scan')
  const [manualCode, setManualCode] = useState('')
  const [cameraActive, setCameraActive] = useState(false)
  const [recentScans, setRecentScans] = useState<Array<{ name: string; price: number; code: string }>>([])

  const [taxMode, setTaxMode] = useState<'exclusive' | 'inclusive'>('exclusive')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [cashReceived, setCashReceived] = useState('')
  const [receiptDoc, setReceiptDoc] = useState<any | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const controlsRef = useRef<IScannerControls | null>(null)
  const lastScanRef = useRef<{ code: string; ts: number }>({ code: '', ts: 0 })

  const confirmMutation = useMutation({
    mutationFn: (payload: { pairing_code?: string; pairing_token?: string }) =>
      mobileScannerApi.confirmPairing({
        ...payload,
        device_name: navigator.userAgent.includes('iPhone')
          ? 'iPhone Scanner'
          : navigator.userAgent.includes('Android')
            ? 'Android Scanner'
            : 'Mobile Web Scanner',
        device_type: 'mobile_web',
      }),
    onSuccess: (res) => {
      setSessionId(res.session.id)
      setPairingId(res.pairing_id)
      setCounterName(res.session.counter_name)
      toast.success(`Paired to ${res.session.counter_name}`)
    },
    onError: (err: Error) => toast.error(err.message || 'Invalid or expired pairing code'),
  })

  // Auto-pair if opened via QR link ?token=...
  useEffect(() => {
    const token = searchParams.get('token')
    if (token && !sessionId && !confirmMutation.isPending) {
      confirmMutation.mutate({ pairing_token: token })
    }
  }, [searchParams])

  const cartQuery = useQuery<PosCartState>({
    queryKey: ['mobile-scanner', 'cart', sessionId],
    queryFn: () => mobileScannerApi.getCart(sessionId!),
    enabled: Boolean(sessionId),
    refetchInterval: sessionId ? 2000 : false,
  })

  const scanMutation = useMutation({
    mutationFn: ({ code, scanType }: { code: string; scanType: 'barcode' | 'manual' }) =>
      mobileScannerApi.scan({
        pos_session_id: sessionId!,
        pairing_id: pairingId ?? undefined,
        scan_event_uuid: makeUuid(),
        code,
        scan_type: scanType,
      }),
    onSuccess: (res, vars) => {
      if (navigator.vibrate) navigator.vibrate(60)
      if (!res.duplicate && res.matched_product) {
        setRecentScans((prev) => [
          {
            name: res.matched_product!.variant_name
              ? `${res.matched_product!.name} (${res.matched_product!.variant_name})`
              : res.matched_product!.name,
            price: res.matched_product!.unit_price,
            code: vars.code,
          },
          ...prev,
        ].slice(0, 6))
        toast.success(`Added: ${res.matched_product.name}`)
      }
      setManualCode('')
      cartQuery.refetch()
    },
    onError: (err: Error) => toast.error(err.message || 'Product not found'),
  })

  const qtyMutation = useMutation({
    mutationFn: ({ id, qty }: { id: number; qty: number }) =>
      qty <= 0 ? mobileScannerApi.removeCartItem(id) : mobileScannerApi.updateCartItem(id, qty),
    onSuccess: () => cartQuery.refetch(),
    onError: (err: Error) => toast.error(err.message || 'Could not update quantity'),
  })

  const clearMutation = useMutation({
    mutationFn: () => mobileScannerApi.clearCart(sessionId!),
    onSuccess: () => {
      toast.success('Cart cleared.')
      cartQuery.refetch()
    },
  })

  const checkoutMutation = useMutation({
    mutationFn: () => {
      const subtotal = cartQuery.data?.subtotal ?? 0
      const received = cashReceived ? Number(cashReceived) : subtotal
      return mobileScannerApi.completeCheckout({
        pos_session_id: sessionId!,
        idempotency_key: makeUuid(),
        tax_mode: taxMode,
        payments: [{ method: paymentMethod, amount: Math.max(received, subtotal) }],
      })
    },
    onSuccess: (doc) => {
      setReceiptDoc(doc)
      setCashReceived('')
      setTab('receipt')
      cartQuery.refetch()
      toast.success(`Sale completed: ${doc.document_no}`)
    },
    onError: (err: Error) => toast.error(err.message || 'Checkout failed'),
  })

  const printDesktopMutation = useMutation({
    mutationFn: () => mobileScannerApi.requestPrint(receiptDoc.id, sessionId!, 'thermal_80mm'),
    onSuccess: () => toast.success('Print job sent to desktop POS.'),
    onError: (err: Error) => toast.error(err.message || 'Could not send print job'),
  })

  const stopCamera = () => {
    controlsRef.current?.stop()
    controlsRef.current = null
    setCameraActive(false)
  }

  const startCamera = async () => {
    if (!videoRef.current || !sessionId) return
    try {
      const reader = new BrowserMultiFormatReader()
      setCameraActive(true)
      const controls = await reader.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } } },
        videoRef.current,
        (result) => {
          if (!result) return
          const code = result.getText().trim()
          const now = Date.now()
          if (code === lastScanRef.current.code && now - lastScanRef.current.ts < 1500) {
            return
          }
          lastScanRef.current = { code, ts: now }
          if (!scanMutation.isPending) {
            scanMutation.mutate({ code, scanType: 'barcode' })
          }
        },
      )
      controlsRef.current = controls
    } catch {
      setCameraActive(false)
      toast.error('Camera unavailable. Use manual barcode entry below.')
    }
  }

  useEffect(() => {
    return () => stopCamera()
  }, [])

  const disconnect = async () => {
    stopCamera()
    if (pairingId) {
      await mobileScannerApi.disconnect({ pairing_id: pairingId }).catch(() => null)
    }
    setSessionId(null)
    setPairingId(null)
    setRecentScans([])
    setTab('scan')
  }

  // Pairing Screen
  if (!sessionId) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-10 flex items-center justify-center">
        <Card className="w-full max-w-sm bg-white shadow-sm">
          <CardContent className="p-6 space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">GOSIKA Mobile Scanner</h1>
              <p className="mt-1 text-xs text-slate-500">
                Enter the 6-digit pairing code shown on your desktop POS screen.
              </p>
            </div>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                if (pairingCode.trim()) confirmMutation.mutate({ pairing_code: pairingCode.trim() })
              }}
            >
              <Input
                inputMode="numeric"
                maxLength={6}
                placeholder="e.g. 482193"
                value={pairingCode}
                onChange={(e) => setPairingCode(e.target.value.replace(/\D/g, ''))}
                className="text-center font-mono text-xl tracking-[0.25em]"
              />
              <Button
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-700"
                loading={confirmMutation.isPending}
                disabled={pairingCode.length < 6}
              >
                Connect to POS
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    )
  }

  const cart = cartQuery.data
  const items = cart?.items ?? []
  const subtotal = cart?.subtotal ?? 0
  const changeDue = cashReceived ? Math.max(0, Number(cashReceived) - subtotal) : 0

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col max-w-md mx-auto border-x border-slate-200 bg-white">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">GOSIKA POS SCANNER</p>
          <p className="truncate text-[11px] text-slate-300">
            {tenantName} · {counterName}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="success" className="text-[10px]">Live</Badge>
          <button
            type="button"
            onClick={disconnect}
            aria-label="Disconnect scanner"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <Unplug className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-4 space-y-4 pb-24">
        {tab === 'scan' && (
          <>
            <div className="relative overflow-hidden rounded-xl border border-slate-300 bg-slate-950 aspect-[4/3] flex items-center justify-center">
              <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
              {!cameraActive ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/90 text-white p-4 text-center">
                  <Camera className="h-8 w-8 text-blue-400" />
                  <p className="text-xs text-slate-300">Tap below to start rear camera scanning</p>
                  <Button size="sm" onClick={startCamera} className="bg-blue-600 hover:bg-blue-700">
                    Start Camera
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={stopCamera}
                  className="absolute bottom-2 right-2"
                >
                  Stop
                </Button>
              )}
            </div>

            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const code = manualCode.trim()
                if (code) scanMutation.mutate({ code, scanType: 'manual' })
              }}
            >
              <Input
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Enter barcode or SKU manually..."
              />
              <Button type="submit" loading={scanMutation.isPending}>Add</Button>
            </form>

            {recentScans.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Recently Scanned</p>
                {recentScans.map((s, idx) => (
                  <div key={`${s.code}-${idx}`} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{s.name}</p>
                      <p className="text-[11px] text-slate-500">{s.code}</p>
                    </div>
                    <span className="font-semibold text-blue-600">NPR {s.price.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'cart' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Live Cart ({cart?.total_quantity ?? 0})</h2>
              <Button
                variant="ghost"
                size="sm"
                disabled={items.length === 0 || clearMutation.isPending}
                onClick={() => clearMutation.mutate()}
              >
                Clear
              </Button>
            </div>
            {items.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">Cart is empty. Scan an item to begin.</p>
            ) : (
              items.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{item.product_name}</p>
                    {item.variant_name && <p className="text-xs text-slate-500">{item.variant_name}</p>}
                    <p className="text-xs text-blue-600 font-medium">NPR {item.line_total.toFixed(2)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => qtyMutation.mutate({ id: item.id, qty: item.quantity - 1 })}>
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <span className="w-7 text-center text-sm font-bold">{item.quantity}</span>
                    <Button size="sm" variant="secondary" onClick={() => qtyMutation.mutate({ id: item.id, qty: item.quantity + 1 })}>
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => qtyMutation.mutate({ id: item.id, qty: 0 })}>
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'checkout' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Mobile Checkout</h2>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Items</span>
                <span className="font-medium">{cart?.total_quantity ?? 0}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-1 border-t border-slate-200">
                <span>Total</span>
                <span>NPR {subtotal.toFixed(2)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Tax Mode</label>
                <select
                  value={taxMode}
                  onChange={(e) => setTaxMode(e.target.value as 'exclusive' | 'inclusive')}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="exclusive">Exclusive (0% VAT)</option>
                  <option value="inclusive">Inclusive (VAT % incl.)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="cash">Cash</option>
                  <option value="esewa">eSewa</option>
                  <option value="card">Card</option>
                  <option value="bank_transfer">Bank Transfer</option>
                </select>
              </div>
            </div>

            {paymentMethod === 'cash' && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Cash Received (optional)</label>
                <Input
                  type="number"
                  step="0.01"
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  placeholder={subtotal.toFixed(2)}
                />
                {changeDue > 0 && (
                  <p className="text-xs font-semibold text-emerald-700">Change to return: NPR {changeDue.toFixed(2)}</p>
                )}
              </div>
            )}

            <Button
              className="w-full bg-emerald-600 hover:bg-emerald-700 py-5 text-base"
              disabled={items.length === 0}
              loading={checkoutMutation.isPending}
              onClick={() => checkoutMutation.mutate()}
            >
              Complete Sale · NPR {subtotal.toFixed(2)}
            </Button>
          </div>
        )}

        {tab === 'receipt' && receiptDoc && (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">Sale Completed</h2>
              <p className="font-mono text-xs text-slate-500">{receiptDoc.document_no}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-left space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600">Total</span>
                <span className="font-bold">NPR {Number(receiptDoc.total_amount ?? 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">VAT ({receiptDoc.tax_mode})</span>
                <span>NPR {Number(receiptDoc.tax_amount ?? 0).toFixed(2)}</span>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <Button
                onClick={() =>
                  printThermalReceipt({
                    businessName: tenantName,
                    documentNo: receiptDoc.document_no,
                    dateText: new Date().toLocaleDateString(),
                    cashierName: userName,
                    paymentStatus: receiptDoc.payment_status ?? 'paid',
                    taxMode: receiptDoc.tax_mode,
                    showTax: Number(receiptDoc.tax_amount ?? 0) > 0,
                    paperSize: '80mm',
                    lines: (receiptDoc.lines ?? []).map((l: any) => ({
                      name: l.product_name,
                      quantity: Number(l.quantity),
                      unitPrice: Number(l.unit_price),
                      lineTotal: Number(l.line_total),
                    })),
                    subtotal: Number(receiptDoc.subtotal ?? receiptDoc.total_amount ?? 0),
                    taxableAmount: Number(receiptDoc.taxable_amount ?? receiptDoc.total_amount ?? 0),
                    taxAmount: Number(receiptDoc.tax_amount ?? 0),
                    totalAmount: Number(receiptDoc.total_amount ?? 0),
                    paidAmount: Number(receiptDoc.paid_amount ?? receiptDoc.total_amount ?? 0),
                    dueAmount: Number(receiptDoc.due_amount ?? 0),
                    changeDue: Number(receiptDoc.change_due ?? 0),
                  })
                }
              >
                <Printer className="h-4 w-4" /> Print on Mobile
              </Button>
              <Button
                variant="secondary"
                loading={printDesktopMutation.isPending}
                onClick={() => printDesktopMutation.mutate()}
              >
                Send to Desktop Printer
              </Button>
              <Button variant="ghost" onClick={() => setTab('scan')}>
                New Sale
              </Button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 max-w-md mx-auto border-t border-slate-200 bg-white px-4 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setTab('scan')}
          className={`flex-1 rounded-lg py-2 text-xs font-semibold flex flex-col items-center gap-0.5 ${tab === 'scan' ? 'bg-blue-50 text-blue-600' : 'text-slate-500'}`}
        >
          <Camera className="h-4 w-4" /> Scan
        </button>
        <button
          type="button"
          onClick={() => setTab('cart')}
          className={`flex-1 rounded-lg py-2 text-xs font-semibold flex flex-col items-center gap-0.5 ${tab === 'cart' ? 'bg-blue-50 text-blue-600' : 'text-slate-500'}`}
        >
          <ShoppingCart className="h-4 w-4" /> Cart ({cart?.total_quantity ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setTab('checkout')}
          disabled={items.length === 0}
          className={`flex-1 rounded-lg py-2 text-xs font-semibold flex flex-col items-center gap-0.5 ${tab === 'checkout' ? 'bg-emerald-50 text-emerald-700' : 'text-slate-500'} disabled:opacity-40`}
        >
          <CreditCard className="h-4 w-4" /> NPR {subtotal.toFixed(0)}
        </button>
      </nav>
    </div>
  )
}
