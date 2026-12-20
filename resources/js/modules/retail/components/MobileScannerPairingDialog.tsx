import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { Smartphone, RefreshCcw, Unplug, CheckCircle2 } from 'lucide-react'
import { Badge, Button } from '@/components/ui'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from 'sonner'
import { mobileScannerApi, type PairingResponse, type PosSessionState } from '../mobile-scanner-api'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: PosSessionState | null
  onSessionRefresh: () => void
}

export function MobileScannerPairingDialog({ open, onOpenChange, session, onSessionRefresh }: Props) {
  const [pairing, setPairing] = useState<PairingResponse | null>(null)
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [secondsLeft, setSecondsLeft] = useState<number>(0)

  const pairMutation = useMutation({
    mutationFn: () => mobileScannerApi.createPairing(session!.id),
    onSuccess: async (res) => {
      setPairing(res)
      const url = `${window.location.origin}/pos/scanner?token=${encodeURIComponent(res.pairing_token)}`
      const dataUrl = await QRCode.toDataURL(url, { width: 220, margin: 1 })
      setQrDataUrl(dataUrl)
    },
    onError: (err: Error) => toast.error(err.message || 'Could not generate pairing code'),
  })

  const disconnectMutation = useMutation({
    mutationFn: (pairingId: number) => mobileScannerApi.disconnect({ pairing_id: pairingId }),
    onSuccess: () => {
      toast.success('Mobile scanner disconnected.')
      onSessionRefresh()
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to disconnect'),
  })

  const statusQuery = useQuery({
    queryKey: ['mobile-scanner', 'session-status', session?.id],
    queryFn: () => mobileScannerApi.sessionStatus(session!.id),
    enabled: open && Boolean(session?.id),
    refetchInterval: open ? 2500 : false,
  })

  useEffect(() => {
    if (open && session?.id && !pairing && !pairMutation.isPending) {
      pairMutation.mutate()
    }
    if (!open) {
      setPairing(null)
      setQrDataUrl('')
    }
  }, [open, session?.id])

  useEffect(() => {
    if (!pairing?.expires_at) return
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(pairing.expires_at).getTime() - Date.now()) / 1000))
      setSecondsLeft(diff)
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [pairing?.expires_at])

  const pairedDevices = statusQuery.data?.paired_devices ?? session?.paired_devices ?? []
  const mins = Math.floor(secondsLeft / 60)
  const secs = String(secondsLeft % 60).padStart(2, '0')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-blue-600" />
            Connect Mobile Scanner
          </DialogTitle>
          <DialogDescription>
            Scan the QR code with your phone camera or open <code className="text-xs">/pos/scanner</code> and enter the 6-digit code.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
            <div className="mb-2 flex items-center gap-2 text-xs text-slate-600">
              <span>{session?.counter_name ?? 'Counter 01'}</span>
              <span>·</span>
              <Badge variant={pairedDevices.length > 0 ? 'success' : 'warning'}>
                {pairedDevices.length > 0 ? `${pairedDevices.length} Connected` : 'Waiting for phone'}
              </Badge>
            </div>

            {qrDataUrl ? (
              <img src={qrDataUrl} alt="Mobile Scanner Pairing QR" className="h-44 w-44 rounded-lg border bg-white p-2" />
            ) : (
              <div className="flex h-44 w-44 items-center justify-center rounded-lg border bg-white text-xs text-slate-400">
                Generating QR...
              </div>
            )}

            {pairing ? (
              <div className="mt-3 space-y-1">
                <p className="text-xs uppercase tracking-wider text-slate-500">Pairing Code</p>
                <p className="font-mono text-2xl font-bold tracking-[0.2em] text-slate-900">
                  {pairing.pairing_code}
                </p>
                <p className="text-xs text-slate-500">
                  {secondsLeft > 0 ? `Expires in ${mins}:${secs}` : 'Expired — regenerate a new code'}
                </p>
              </div>
            ) : null}

            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => pairMutation.mutate()}
              loading={pairMutation.isPending}
            >
              <RefreshCcw className="h-3.5 w-3.5" /> New Code
            </Button>
          </div>

          {pairedDevices.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Paired Devices</p>
              {pairedDevices.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">{d.device_name || 'Mobile Scanner'}</p>
                      <p className="text-[11px] text-slate-500">{d.device_type}</p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => disconnectMutation.mutate(d.id)}
                    loading={disconnectMutation.isPending}
                  >
                    <Unplug className="h-3.5 w-3.5 text-red-600" />
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
