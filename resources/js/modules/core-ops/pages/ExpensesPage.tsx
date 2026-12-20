import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Receipt } from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from '@/components/ui'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAuthStore } from '@/stores/auth-store'
import { coreOpsApi } from '../api'

const EXPENSE_CATEGORIES = [
  'Rent',
  'Salary',
  'Electricity',
  'Internet',
  'Transport',
  'Delivery',
  'Maintenance',
  'Marketing',
  'Office Supplies',
  'Other',
]

export default function ExpensesPage() {
  const qc = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    category: 'Rent',
    expense_date: new Date().toISOString().slice(0, 10),
    amount: '',
    payment_method: 'cash',
    reference: '',
    description: '',
  })

  const query = useQuery({
    queryKey: ['core-ops', 'expenses', page],
    queryFn: () => coreOpsApi.expenses(page),
  })

  const createMut = useMutation({
    mutationFn: () =>
      coreOpsApi.storeExpense({
        category: form.category,
        expense_date: form.expense_date,
        amount: Number(form.amount),
        payment_method: form.payment_method,
        reference: form.reference.trim() || undefined,
        description: form.description.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Expense recorded.')
      setOpen(false)
      setForm({
        category: 'Rent',
        expense_date: new Date().toISOString().slice(0, 10),
        amount: '',
        payment_method: 'cash',
        reference: '',
        description: '',
      })
      qc.invalidateQueries({ queryKey: ['core-ops', 'expenses'] })
    },
    onError: (err: Error) => toast.error(err.message || 'Could not record expense'),
  })

  const rows = query.data?.data ?? []
  const totalShown = rows.reduce((acc, r) => acc + Number(r.amount), 0)

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Expenses"
        description="Track operating expenses across rent, utilities, salaries, transport, and supplies."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Record Expense
          </Button>
        }
      />

      {rows.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted">Records on page</p>
              <p className="mt-1 text-2xl font-bold text-ink">{rows.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted">Total shown</p>
              <p className="mt-1 text-2xl font-bold text-ink">
                {currency} {totalShown.toFixed(2)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted">Total recorded</p>
              <p className="mt-1 text-2xl font-bold text-ink">{query.data?.total ?? rows.length}</p>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : query.isError ? (
            <div className="p-6">
              <ErrorState
                title="Could not load expenses"
                description="Unable to fetch expense records right now."
                onRetry={() => query.refetch()}
              />
            </div>
          ) : rows.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Receipt className="h-6 w-6" />}
                title="No expenses recorded"
                description="Add your first expense to track cash outflows and operating costs."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Category</th>
                    <th className="px-4 py-3 font-medium">Description</th>
                    <th className="px-4 py-3 font-medium">Method</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-canvas/40">
                      <td className="px-4 py-3 text-muted">{r.expense_date}</td>
                      <td className="px-4 py-3 font-medium text-ink">{r.category}</td>
                      <td className="px-4 py-3 text-muted">
                        <div>{r.description || '—'}</div>
                        {r.reference ? <div className="text-[11px] font-mono">{r.reference}</div> : null}
                      </td>
                      <td className="px-4 py-3 capitalize text-muted">{r.payment_method.replace('_', ' ')}</td>
                      <td className="px-4 py-3">
                        <Badge variant={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}>
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-ink">
                        {currency} {Number(r.amount).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {query.data && query.data.last_page > 1 && (
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-xs text-muted">
            Page {query.data.current_page} of {query.data.last_page}
          </span>
          <Button variant="secondary" size="sm" disabled={page >= query.data.last_page} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Expense</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              createMut.mutate()
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink">Category *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink">Date *</label>
                <Input
                  type="date"
                  required
                  value={form.expense_date}
                  onChange={(e) => setForm((f) => ({ ...f, expense_date: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink">Amount ({currency}) *</label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={form.amount}
                  onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-ink">Method</label>
                <select
                  value={form.payment_method}
                  onChange={(e) => setForm((f) => ({ ...f, payment_method: e.target.value }))}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
                >
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="esewa">eSewa</option>
                  <option value="card">Card</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink">Reference / Voucher #</label>
              <Input
                value={form.reference}
                onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))}
                placeholder="Optional bill or voucher ref"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink">Description</label>
              <Input
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Short note"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" loading={createMut.isPending}>Save Expense</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
