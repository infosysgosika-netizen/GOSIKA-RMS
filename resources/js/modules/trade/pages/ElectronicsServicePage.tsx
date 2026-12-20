import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Cpu, Plus, ShieldCheck, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Button, Card, CardContent, Input, PageHeader } from '@/components/ui'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getData, patchData, postData } from '@/lib/api/client'
import { useAuthStore } from '@/stores/auth-store'

interface SerialRow {
  id: number
  product_name: string
  serial_number: string
  imei_1: string | null
  customer_name: string | null
  warranty_months: number
  warranty_end_date: string | null
  status: string
}

interface RepairJobRow {
  id: number
  job_no: string
  job_type: string
  device_label: string
  customer_name: string | null
  reported_issue: string
  estimated_cost: number | string
  final_cost: number | string
  status: string
}

interface SimpleOption {
  id: number
  name: string
}

export default function ElectronicsServicePage() {
  const qc = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const [tab, setTab] = useState<'devices' | 'jobs'>('devices')
  const [search, setSearch] = useState('')
  const [deviceOpen, setDeviceOpen] = useState(false)
  const [jobOpen, setJobOpen] = useState(false)

  const [devForm, setDevForm] = useState({ product_id: '', serial_number: '', imei_1: '', warranty_months: '12', unit_cost: '0' })
  const [jobForm, setJobForm] = useState({ job_type: 'repair', customer_id: '', device_label: '', reported_issue: '', estimated_cost: '0' })

  const serialsQuery = useQuery({
    queryKey: ['trade', 'serials', search],
    queryFn: () => getData<{ data: SerialRow[] }>('/trade/serials', search ? { search } : undefined),
    enabled: tab === 'devices',
  })
  const jobsQuery = useQuery({
    queryKey: ['trade', 'repair-jobs'],
    queryFn: () => getData<{ data: RepairJobRow[] }>('/trade/repair-jobs'),
    enabled: tab === 'jobs',
  })
  const productsQuery = useQuery({
    queryKey: ['trade', 'products'],
    queryFn: () => getData<{ data?: SimpleOption[] } | SimpleOption[]>('/products', { per_page: 200 }),
  })
  const customersQuery = useQuery({
    queryKey: ['trade', 'customers'],
    queryFn: () => getData<{ data?: SimpleOption[] } | SimpleOption[]>('/customers', { per_page: 200 }),
  })

  const products: SimpleOption[] = Array.isArray(productsQuery.data) ? productsQuery.data : (productsQuery.data?.data ?? [])
  const customers: SimpleOption[] = Array.isArray(customersQuery.data) ? customersQuery.data : (customersQuery.data?.data ?? [])

  const addDevice = useMutation({
    mutationFn: () =>
      postData('/trade/serials', {
        product_id: Number(devForm.product_id),
        serial_number: devForm.serial_number.trim(),
        imei_1: devForm.imei_1.trim() || undefined,
        warranty_months: Number(devForm.warranty_months || 0),
        unit_cost: Number(devForm.unit_cost || 0),
      }),
    onSuccess: () => {
      toast.success('Device registered.')
      setDeviceOpen(false)
      setDevForm({ product_id: '', serial_number: '', imei_1: '', warranty_months: '12', unit_cost: '0' })
      qc.invalidateQueries({ queryKey: ['trade', 'serials'] })
    },
    onError: (e: Error) => toast.error(e.message || 'Could not register device'),
  })

  const sellDevice = useMutation({
    mutationFn: (id: number) => postData(`/trade/serials/${id}/sell`, {}),
    onSuccess: () => {
      toast.success('Device marked sold & warranty activated.')
      qc.invalidateQueries({ queryKey: ['trade', 'serials'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const addJob = useMutation({
    mutationFn: () =>
      postData('/trade/repair-jobs', {
        job_type: jobForm.job_type,
        customer_id: jobForm.customer_id ? Number(jobForm.customer_id) : undefined,
        device_label: jobForm.device_label.trim(),
        reported_issue: jobForm.reported_issue.trim(),
        estimated_cost: Number(jobForm.estimated_cost || 0),
      }),
    onSuccess: () => {
      toast.success('Service job created.')
      setJobOpen(false)
      setJobForm({ job_type: 'repair', customer_id: '', device_label: '', reported_issue: '', estimated_cost: '0' })
      qc.invalidateQueries({ queryKey: ['trade', 'repair-jobs'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const advanceJob = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      patchData(`/trade/repair-jobs/${id}/status`, { status }),
    onSuccess: () => {
      toast.success('Job status updated.')
      qc.invalidateQueries({ queryKey: ['trade', 'repair-jobs'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Devices, Warranty & Service Jobs"
        description="Track unique IMEI/serial numbers, activate warranties on sale, and manage repair or appliance installation jobs."
        actions={
          tab === 'devices' ? (
            <Button size="sm" onClick={() => setDeviceOpen(true)}><Plus className="h-4 w-4" /> Register Device</Button>
          ) : (
            <Button size="sm" onClick={() => setJobOpen(true)}><Plus className="h-4 w-4" /> New Service Job</Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-line bg-surface p-1">
          <button type="button" onClick={() => setTab('devices')} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${tab === 'devices' ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}>
            <Cpu className="h-4 w-4" /> Serial / IMEI & Warranty
          </button>
          <button type="button" onClick={() => setTab('jobs')} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${tab === 'jobs' ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}>
            <Wrench className="h-4 w-4" /> Repair & Installation Jobs
          </button>
        </div>
        {tab === 'devices' && (
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search IMEI, serial, or model..." className="max-w-xs" />
        )}
      </div>

      {tab === 'devices' ? (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Serial #</th>
                  <th className="px-4 py-3 font-medium">IMEI 1</th>
                  <th className="px-4 py-3 font-medium">Warranty</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(serialsQuery.data?.data ?? []).map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-medium text-ink">{s.product_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{s.serial_number}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{s.imei_1 || '—'}</td>
                    <td className="px-4 py-3 text-xs text-muted">
                      {s.warranty_end_date ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700"><ShieldCheck className="h-3.5 w-3.5" /> Until {s.warranty_end_date}</span>
                      ) : `${s.warranty_months} mo`}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={s.status === 'in_stock' ? 'success' : s.status === 'sold' ? 'info' : 'warning'}>
                        {s.status.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {s.status === 'in_stock' && (
                        <Button size="sm" variant="secondary" onClick={() => sellDevice.mutate(s.id)}>Mark Sold</Button>
                      )}
                    </td>
                  </tr>
                ))}
                {(serialsQuery.data?.data ?? []).length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No serial/IMEI devices registered yet.</td></tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Job #</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Device</th>
                  <th className="px-4 py-3 font-medium">Issue</th>
                  <th className="px-4 py-3 text-right font-medium">Est. Cost</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(jobsQuery.data?.data ?? []).map((j) => (
                  <tr key={j.id}>
                    <td className="px-4 py-3 font-mono text-xs text-ink">{j.job_no}</td>
                    <td className="px-4 py-3 capitalize">{j.job_type}</td>
                    <td className="px-4 py-3 font-medium text-ink">{j.device_label}</td>
                    <td className="px-4 py-3 text-muted max-w-[220px] truncate">{j.reported_issue}</td>
                    <td className="px-4 py-3 text-right">{currency} {Number(j.estimated_cost).toFixed(2)}</td>
                    <td className="px-4 py-3"><Badge variant={j.status === 'delivered' ? 'success' : 'info'}>{j.status.replace('_', ' ')}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      <select
                        value={j.status}
                        onChange={(e) => advanceJob.mutate({ id: j.id, status: e.target.value })}
                        className="rounded border border-line bg-surface px-2 py-1 text-xs"
                      >
                        {['received', 'inspection', 'diagnosis', 'waiting_approval', 'waiting_parts', 'repairing', 'quality_check', 'ready', 'delivered', 'cancelled'].map((st) => (
                          <option key={st} value={st}>{st.replace('_', ' ')}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
                {(jobsQuery.data?.data ?? []).length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-muted">No service jobs created yet.</td></tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Dialog open={deviceOpen} onOpenChange={setDeviceOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Register Tracked Device</DialogTitle></DialogHeader>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); addDevice.mutate() }}>
            <select required value={devForm.product_id} onChange={(e) => setDevForm((f) => ({ ...f, product_id: e.target.value }))} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <option value="">Select product / model *</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <Input required placeholder="Serial Number *" value={devForm.serial_number} onChange={(e) => setDevForm((f) => ({ ...f, serial_number: e.target.value }))} />
            <Input placeholder="IMEI 1 (optional)" value={devForm.imei_1} onChange={(e) => setDevForm((f) => ({ ...f, imei_1: e.target.value }))} />
            <div className="grid grid-cols-2 gap-3">
              <Input type="number" min="0" placeholder="Warranty Months" value={devForm.warranty_months} onChange={(e) => setDevForm((f) => ({ ...f, warranty_months: e.target.value }))} />
              <Input type="number" step="0.01" min="0" placeholder={`Cost (${currency})`} value={devForm.unit_cost} onChange={(e) => setDevForm((f) => ({ ...f, unit_cost: e.target.value }))} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setDeviceOpen(false)}>Cancel</Button>
              <Button type="submit" loading={addDevice.isPending}>Register</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={jobOpen} onOpenChange={setJobOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>New Repair / Installation Job</DialogTitle></DialogHeader>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); addJob.mutate() }}>
            <select value={jobForm.job_type} onChange={(e) => setJobForm((f) => ({ ...f, job_type: e.target.value }))} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <option value="repair">Repair Job</option>
              <option value="installation">Installation</option>
              <option value="service">After-Sales Service</option>
            </select>
            <select value={jobForm.customer_id} onChange={(e) => setJobForm((f) => ({ ...f, customer_id: e.target.value }))} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <option value="">Customer (optional)</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <Input required placeholder="Device / Appliance Model *" value={jobForm.device_label} onChange={(e) => setJobForm((f) => ({ ...f, device_label: e.target.value }))} />
            <Input required placeholder="Reported issue or installation notes *" value={jobForm.reported_issue} onChange={(e) => setJobForm((f) => ({ ...f, reported_issue: e.target.value }))} />
            <Input type="number" step="0.01" min="0" placeholder={`Estimated Cost (${currency})`} value={jobForm.estimated_cost} onChange={(e) => setJobForm((f) => ({ ...f, estimated_cost: e.target.value }))} />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setJobOpen(false)}>Cancel</Button>
              <Button type="submit" loading={addJob.isPending}>Create Job</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
