import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, Lock, Plus } from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  Pagination,
  StatCard,
  StatusBadge,
  Textarea,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { PERMISSIONS } from '@/lib/permissions'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import { shiftsApi } from '../api'
import type { CashierShift } from '../types'

export default function ShiftsPage() {
  const queryClient = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SHIFT_MANAGE))

  const [page, setPage] = useState(1)
  const [openModal, setOpenModal] = useState(false)
  const [openingFloat, setOpeningFloat] = useState('5000')
  const [closeTarget, setCloseTarget] = useState<CashierShift | null>(null)
  const [closingCount, setClosingCount] = useState('')
  const [closeNotes, setCloseNotes] = useState('')

  const query = useQuery({
    queryKey: ['shifts', { page }],
    queryFn: () => shiftsApi.list({ page, per_page: 20 }),
  })

  const openMutation = useMutation({
    mutationFn: () => shiftsApi.open(Number(openingFloat) || 0),
    onSuccess: () => {
      toast.success('Cashier shift opened')
      queryClient.invalidateQueries({ queryKey: ['shifts'] })
      setOpenModal(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const closeMutation = useMutation({
    mutationFn: () =>
      shiftsApi.close(closeTarget!.id, {
        closing_count: Number(closingCount) || 0,
        notes: closeNotes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Shift closed and reconciled')
      queryClient.invalidateQueries({ queryKey: ['shifts'] })
      setCloseTarget(null)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const rows = query.data?.data ?? []
  const openShift = rows.find((shift) => shift.status === 'open')

  const columns: Column<CashierShift>[] = [
    {
      key: 'cashier',
      header: 'Cashier & Branch',
      cell: (row) => (
        <div>
          <p className="font-medium text-ink">
            {row.cashier?.name ?? (typeof row.opened_by === 'object' ? row.opened_by?.name : row.opened_by) ?? 'Cashier'}
          </p>
          <p className="text-xs text-muted">{row.branch?.name ?? 'Active branch'}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'opening_float',
      header: 'Opening float',
      cell: (row) => <span className="font-mono text-sm">{formatCurrency(row.opening_float, currency)}</span>,
    },
    {
      key: 'sales',
      header: 'Cash / Card / Digital',
      hideBelow: 'md',
      cell: (row) => (
        <span className="font-mono text-xs text-muted">
          {formatCurrency(row.cash_sales ?? 0, currency)} · {formatCurrency(row.card_sales ?? 0, currency)} ·{' '}
          {formatCurrency((row.total_sales ?? 0) - (row.cash_sales ?? 0) - (row.card_sales ?? 0), currency)}
        </span>
      ),
    },
    {
      key: 'variance',
      header: 'Variance',
      cell: (row) => {
        if (row.variance == null) return <span className="text-xs text-muted">—</span>
        const value = Number(row.variance)
        return (
          <span
            className={`font-mono text-sm font-semibold ${
              value === 0 ? 'text-[#177245]' : value > 0 ? 'text-[#177245]' : 'text-[#B03A2E]'
            }`}
          >
            {value > 0 ? '+' : ''}
            {formatCurrency(value, currency)}
          </span>
        )
      },
    },
    {
      key: 'opened_at',
      header: 'Opened',
      hideBelow: 'lg',
      cell: (row) => <span className="text-xs text-muted">{formatDateTime(row.opened_at)}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        canManage && row.status === 'open' ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setCloseTarget(row)
              setClosingCount(String(row.expected_closing ?? row.opening_float))
              setCloseNotes('')
            }}
          >
            <Lock className="h-3.5 w-3.5" /> Close shift
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Cashier shifts"
        description="Open registers, track cash vs digital drawers, and reconcile closing cash counts."
        actions={
          canManage && !openShift ? (
            <Button onClick={() => setOpenModal(true)}>
              <Plus className="h-4 w-4" /> Open shift
            </Button>
          ) : null
        }
      />

      {openShift ? (
        <Card className="border-forest/25 bg-soft/40">
          <CardHeader>
            <div>
              <CardTitle className="text-base">Active open shift</CardTitle>
              <p className="text-xs text-muted">
                Opened {formatDateTime(openShift.opened_at)} · {openShift.branch?.name ?? 'Active branch'}
              </p>
            </div>
            {canManage ? (
              <Button
                onClick={() => {
                  setCloseTarget(openShift)
                  setClosingCount(String(openShift.expected_closing ?? openShift.opening_float))
                  setCloseNotes('')
                }}
              >
                <Lock className="h-4 w-4" /> Close active shift
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Opening float" value={formatCurrency(openShift.opening_float, currency)} />
            <StatCard label="Cash sales" value={formatCurrency(openShift.cash_sales ?? 0, currency)} tone="default" />
            <StatCard label="Expected cash drawer" value={formatCurrency(openShift.expected_closing ?? openShift.opening_float, currency)} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="p-0">
          {query.isError ? (
            <ErrorState
              title="Could not load shifts"
              description={normalizeApiError(query.error).message}
              onRetry={() => query.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={rows}
              loading={query.isLoading}
              rowKey={(row) => row.id}
              emptyIcon={<Clock />}
              emptyTitle="No cashier shifts recorded"
              emptyDescription="Open a cashier shift before taking POS cash payments."
            />
          )}
        </CardContent>
        {query.data?.meta ? <Pagination page={page} meta={query.data.meta} onPageChange={setPage} /> : null}
      </Card>

      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Open cashier shift</DialogTitle>
            <DialogDescription>Count and record the starting cash drawer float.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              openMutation.mutate()
            }}
          >
            <FormField label={`Opening cash float (${currency})`} required>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={openingFloat}
                onChange={(e) => setOpeningFloat(e.target.value)}
                required
              />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setOpenModal(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={openMutation.isPending}>
                Open shift
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(closeTarget)} onOpenChange={(open) => !open && setCloseTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close & reconcile shift</DialogTitle>
            <DialogDescription>
              Enter the physical cash counted in the register to compute variance.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              closeMutation.mutate()
            }}
          >
            <FormField label={`Counted closing cash (${currency})`} required>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={closingCount}
                onChange={(e) => setClosingCount(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Reconciliation notes">
              <Textarea value={closeNotes} onChange={(e) => setCloseNotes(e.target.value)} rows={3} />
            </FormField>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setCloseTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={closeMutation.isPending}>
                Close shift
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
