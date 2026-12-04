import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { toast } from 'sonner'
import {
  Copy,
  ExternalLink,
  Link2,
  MapPin,
  Pencil,
  Printer,
  QrCode,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react'
import {
  Badge,
  Button,
  buttonVariants,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  StatusBadge,
} from '@/components/ui'
import { cn, formatCurrency, titleCase } from '@/lib/utils'
import { normalizeApiError } from '@/lib/api/client'
import { useAuthStore } from '@/stores/auth-store'
import type { TableStatus } from '@/types'
import { tableApi, tableKeys } from '@/modules/tables/api'
import type { TableRecord } from '@/modules/tables/types'
import { TABLE_STATUS_META } from '@/modules/tables/components/TableCard'

const STATUSES: TableStatus[] = ['available', 'occupied', 'reserved', 'cleaning']

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

interface TableDetailDialogProps {
  table: TableRecord | null
  areaName?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  canManage: boolean
  onEdit: (table: TableRecord) => void
  onDelete: (table: TableRecord) => void
}

export function TableDetailDialog({
  table,
  areaName,
  open,
  onOpenChange,
  canManage,
  onEdit,
  onDelete,
}: TableDetailDialogProps) {
  const queryClient = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const tenantSlug = useAuthStore((s) => s.user?.tenant?.slug ?? '')
  const branch = useAuthStore(
    (s) => s.user?.branches.find((item) => item.id === s.activeBranchId) ?? s.user?.branches?.[0],
  )
  const branchSlug = (branch as { slug?: string } | undefined)?.slug
  const restaurantName = useAuthStore((s) => s.user?.tenant?.name ?? 'Restaurant')

  const qrLink = useMemo(() => {
    if (!table) return ''
    if (table.qr_url) return table.qr_url
    if (!table.qr_token) return ''
    const slug = branchSlug ?? branch?.code?.toLowerCase() ?? ''
    if (!tenantSlug || !slug) return ''
    return `${window.location.origin}/menu/${tenantSlug}/${slug}/${table.qr_token}`
  }, [table, branchSlug, branch?.code, tenantSlug])

  const statusMutation = useMutation({
    mutationFn: (status: TableStatus) => tableApi.setStatus(table!.id, status),
    onSuccess: (_data, status) => {
      toast.success(`Table marked ${titleCase(status)}`)
      queryClient.invalidateQueries({ queryKey: tableKeys.all })
      queryClient.invalidateQueries({ queryKey: ['dining-areas'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  if (!table) return null

  const meta = TABLE_STATUS_META[table.status] ?? TABLE_STATUS_META.available

  const copyLink = async () => {
    if (!qrLink) return
    try {
      await navigator.clipboard.writeText(qrLink)
      toast.success('Table link copied')
    } catch {
      toast.error('Could not copy the link. Select it manually instead.')
    }
  }

  const printQrPage = async () => {
    if (!qrLink) return
    const printWindow = window.open('', '_blank', 'width=560,height=680')
    if (!printWindow) {
      toast.error('Allow pop-ups to print the QR page.')
      return
    }

    let qrImageUrl: string
    try {
      qrImageUrl = await QRCode.toDataURL(qrLink, {
        errorCorrectionLevel: 'H',
        margin: 4,
        width: 360,
      })
    } catch {
      printWindow.close()
      toast.error('Could not generate the table QR code. Please try again.')
      return
    }

    if (printWindow.closed) return

    const label = table.name || `Table ${table.number}`
    printWindow.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(label)} · QR link</title>
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; padding: 32px; font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #202B26; background: #fff; }
      .card { max-width: 420px; margin: 0 auto; border: 1px solid #E3E8E4; border-radius: 18px; padding: 32px; text-align: center; }
      .eyebrow { font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: #78837C; }
      h1 { font-size: 26px; margin: 10px 0 4px; letter-spacing: -.02em; }
      .area { font-size: 13px; color: #78837C; margin: 0 0 24px; }
      .qr-box { border: 1px solid #E3E8E4; border-radius: 12px; padding: 18px; margin-bottom: 22px; }
      .qr-image { display: block; width: 280px; height: 280px; max-width: 100%; margin: 0 auto; image-rendering: pixelated; }
      .url { font-family: 'SFMono-Regular', Consolas, monospace; font-size: 11px; word-break: break-all; background: #FFF1EE; border-radius: 8px; padding: 12px; color: #C91D24; }
      .note { margin-top: 18px; font-size: 11px; line-height: 1.6; color: #78837C; }
      @page { margin: 14mm; }
    </style>
  </head>
  <body>
    <div class="card">
      <p class="eyebrow">${escapeHtml(restaurantName)} · Scan to order</p>
      <h1>${escapeHtml(label)}</h1>
      <p class="area">${escapeHtml(areaName || 'Dining floor')}</p>
      <div class="qr-box">
        <img class="qr-image" src="${qrImageUrl}" alt="Scannable QR code for ${escapeHtml(label)}" />
      </div>
      <p class="url">${escapeHtml(qrLink)}</p>
      <p class="note">Print this page and place it on the table. Guests open the link to browse the menu and place an order.</p>
    </div>
  </body>
</html>`)
    printWindow.document.close()

    const qrImage = printWindow.document.querySelector<HTMLImageElement>('.qr-image')
    if (!qrImage) {
      printWindow.close()
      toast.error('Could not prepare the table QR code for printing.')
      return
    }

    try {
      await qrImage.decode()
    } catch {
      printWindow.close()
      toast.error('Could not load the table QR code for printing.')
      return
    }

    if (printWindow.closed) return
    printWindow.focus()
    printWindow.print()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2.5 pr-6">
            <DialogTitle>{table.name || `Table ${table.number}`}</DialogTitle>
            <StatusBadge status={table.status} />
            <Badge variant="outline">#{table.number}</Badge>
          </div>
          <p className="text-sm text-muted">
            {areaName ?? table.dining_area?.name ?? 'Dining floor'} · {table.capacity} seats
          </p>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-[#FAFBF8] p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <Users className="h-3.5 w-3.5" /> Capacity
            </p>
            <p className="mt-1 text-lg font-semibold text-ink">{table.capacity}</p>
          </div>
          <div className="rounded-xl border border-line bg-[#FAFBF8] p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <MapPin className="h-3.5 w-3.5" /> Area
            </p>
            <p className="mt-1 truncate text-sm font-semibold text-ink">
              {areaName ?? table.dining_area?.name ?? 'Unassigned'}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-[#FAFBF8] p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <Wallet className="h-3.5 w-3.5" /> Waiter
            </p>
            <p className="mt-1 truncate text-sm font-semibold text-ink">
              {table.waiter_name || 'Not assigned'}
            </p>
          </div>
        </div>

        {table.active_order ? (
          <div className={cn('mt-4 rounded-xl border p-4', meta.border, meta.surface)}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                  Active order
                </p>
                <p className="mt-1 font-mono text-base font-semibold text-ink">
                  {table.active_order.order_number}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {formatCurrency(table.active_order.total, currency)} ·{' '}
                  {titleCase(table.active_order.status)}
                </p>
              </div>
              <Link
                to={`/app/orders/${table.active_order.id}`}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                Open order <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : null}

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Change status</h3>
            {!canManage ? <span className="text-[11px] text-muted">Requires tables.manage</span> : null}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STATUSES.map((status) => {
              const statusMeta = TABLE_STATUS_META[status]
              const active = table.status === status
              return (
                <button
                  key={status}
                  type="button"
                  disabled={!canManage || active || statusMutation.isPending}
                  onClick={() => statusMutation.mutate(status)}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2.5 text-[11px] font-semibold transition-all',
                    active
                      ? 'border-forest bg-soft text-forest ring-2 ring-forest/15'
                      : 'border-line bg-surface text-muted hover:border-forest/30 hover:text-ink',
                    !canManage && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', statusMeta.dot)} />
                  {statusMeta.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-line bg-[#FAFBF8] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <QrCode className="h-4 w-4 text-forest" /> Table QR link
            </h3>
            {qrLink ? (
              <Button variant="ghost" size="sm" onClick={copyLink}>
                <Copy className="h-3.5 w-3.5" /> Copy
              </Button>
            ) : null}
          </div>
          {qrLink ? (
            <>
              <p className="mt-2 break-all rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[11px] leading-relaxed text-forest">
                {qrLink}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={qrLink}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open menu link
                </a>
                <Button variant="secondary" size="sm" onClick={printQrPage}>
                  <Printer className="h-3.5 w-3.5" /> Print QR page
                </Button>
              </div>
            </>
          ) : (
            <p className="mt-2 flex items-start gap-2 rounded-lg border border-dashed border-line bg-surface px-3 py-3 text-xs leading-relaxed text-muted">
              <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              No QR token has been generated for this table yet. Save the table and refresh — the API
              will return a link once the token exists.
            </p>
          )}
        </div>

        <DialogFooter>
          {canManage ? (
            <>
              <Button
                variant="danger-soft"
                className="sm:mr-auto"
                onClick={() => {
                  onOpenChange(false)
                  onDelete(table)
                }}
              >
                <Trash2 className="h-4 w-4" /> Delete table
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  onOpenChange(false)
                  onEdit(table)
                }}
              >
                <Pencil className="h-4 w-4" /> Edit table
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
