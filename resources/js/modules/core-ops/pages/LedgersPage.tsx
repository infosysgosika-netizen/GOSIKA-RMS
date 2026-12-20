import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  PageHeader,
} from '@/components/ui'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getData } from '@/lib/api/client'
import { useAuthStore } from '@/stores/auth-store'
import { coreOpsApi } from '../api'

interface PartyOption {
  id: number
  name: string
}

export default function LedgersPage() {
  const qc = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const [tab, setTab] = useState<'customers' | 'suppliers'>('customers')
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('')
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('')
  const [collectOpen, setCollectOpen] = useState(false)
  const [collectForm, setCollectForm] = useState({ amount: '', reference_no: '', description: '' })

  const customersQuery = useQuery({
    queryKey: ['core-ops', 'customers-list'],
    queryFn: () => getData<{ data?: PartyOption[] } | PartyOption[]>('/customers', { per_page: 200 }),
  })
  const suppliersQuery = useQuery({
    queryKey: ['core-ops', 'suppliers-list'],
    queryFn: () => getData<{ data?: PartyOption[] } | PartyOption[]>('/inventory/suppliers', { per_page: 200 }),
  })

  const customers: PartyOption[] = Array.isArray(customersQuery.data)
    ? customersQuery.data
    : (customersQuery.data?.data ?? [])
  const suppliers: PartyOption[] = Array.isArray(suppliersQuery.data)
    ? suppliersQuery.data
    : (suppliersQuery.data?.data ?? [])

  const custLedger = useQuery({
    queryKey: ['core-ops', 'customer-ledger', selectedCustomerId],
    queryFn: () => coreOpsApi.customerLedger(Number(selectedCustomerId)),
    enabled: tab === 'customers' && Boolean(selectedCustomerId),
  })

  const suppLedger = useQuery({
    queryKey: ['core-ops', 'supplier-ledger', selectedSupplierId],
    queryFn: () => coreOpsApi.supplierLedger(Number(selectedSupplierId)),
    enabled: tab === 'suppliers' && Boolean(selectedSupplierId),
  })

  const collectMut = useMutation({
    mutationFn: () =>
      coreOpsApi.collectCustomerPayment(Number(selectedCustomerId), {
        amount: Number(collectForm.amount),
        reference_no: collectForm.reference_no.trim() || undefined,
        description: collectForm.description.trim() || undefined,
      }),
    onSuccess: (res) => {
      toast.success(`Payment collected. New balance: ${currency} ${res.balance.toFixed(2)}`)
      setCollectOpen(false)
      setCollectForm({ amount: '', reference_no: '', description: '' })
      qc.invalidateQueries({ queryKey: ['core-ops', 'customer-ledger', selectedCustomerId] })
    },
    onError: (err: Error) => toast.error(err.message || 'Could not record payment'),
  })

  const activeLedger = tab === 'customers' ? custLedger.data : suppLedger.data
  const entries = activeLedger?.entries ?? []

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Customer & Supplier Ledgers"
        description="Chronological receivable and payable statements with running balances."
        actions={
          tab === 'customers' && selectedCustomerId ? (
            <Button size="sm" onClick={() => setCollectOpen(true)}>
              <Wallet className="h-4 w-4" /> Collect Payment
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-line bg-surface p-1">
          <button
            type="button"
            onClick={() => setTab('customers')}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === 'customers' ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}
          >
            Customer Receivables
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === 'suppliers' ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}
          >
            Supplier Payables
          </button>
        </div>

        {tab === 'customers' ? (
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="min-w-[240px] rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="">Select customer...</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        ) : (
          <select
            value={selectedSupplierId}
            onChange={(e) => setSelectedSupplierId(e.target.value)}
            className="min-w-[240px] rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="">Select supplier...</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}

        {activeLedger ? (
          <Badge variant={activeLedger.balance > 0 ? 'warning' : 'success'}>
            Balance: {currency} {Number(activeLedger.balance).toFixed(2)}
          </Badge>
        ) : null}
      </div>

      <Card>
        <CardContent className="p-0">
          {!activeLedger ? (
            <div className="p-6">
              <EmptyState
                icon={<BookOpen className="h-6 w-6" />}
                title={`Select a ${tab === 'customers' ? 'customer' : 'supplier'}`}
                description="Choose an account above to view chronological debit, credit, and running balance entries."
              />
            </div>
          ) : entries.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<BookOpen className="h-6 w-6" />}
                title="No ledger entries yet"
                description="Transactions will appear here automatically once sales, receipts, or payments are posted."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Description</th>
                    <th className="px-4 py-3 text-right font-medium">Debit</th>
                    <th className="px-4 py-3 text-right font-medium">Credit</th>
                    <th className="px-4 py-3 text-right font-medium">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {entries.map((e) => (
                    <tr key={e.id} className="hover:bg-canvas/40">
                      <td className="px-4 py-3 text-muted">{new Date(e.created_at).toLocaleDateString()}</td>
                      <td className="px-4 py-3 capitalize text-ink">{e.entry_type.replace('_', ' ')}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted">{e.reference_no || '—'}</td>
                      <td className="px-4 py-3 text-muted">{e.description || '—'}</td>
                      <td className="px-4 py-3 text-right text-ink">{Number(e.debit).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right text-emerald-700">{Number(e.credit).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-ink">{Number(e.running_balance).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={collectOpen} onOpenChange={setCollectOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Collect Customer Payment</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              collectMut.mutate()
            }}
          >
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink">Amount ({currency}) *</label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={collectForm.amount}
                onChange={(e) => setCollectForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink">Reference #</label>
              <Input
                value={collectForm.reference_no}
                onChange={(e) => setCollectForm((f) => ({ ...f, reference_no: e.target.value }))}
                placeholder="Optional receipt number"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink">Notes</label>
              <Input
                value={collectForm.description}
                onChange={(e) => setCollectForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Payment description"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setCollectOpen(false)}>Cancel</Button>
              <Button type="submit" loading={collectMut.isPending}>Confirm Payment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
