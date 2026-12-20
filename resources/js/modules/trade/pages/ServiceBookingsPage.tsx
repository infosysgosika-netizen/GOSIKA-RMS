import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Calendar, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Button, Card, CardContent, EmptyState, Input, PageHeader } from '@/components/ui'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getData, patchData, postData } from '@/lib/api/client'
import { useAuthStore } from '@/stores/auth-store'

interface BookingRow {
  id: number
  booking_no: string
  customer_name: string | null
  service_name: string | null
  staff_name: string | null
  booking_date: string
  start_time: string
  end_time: string
  price: number | string
  status: string
}

interface SimpleOption {
  id: number
  name: string
}

export default function ServiceBookingsPage() {
  const qc = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const [dateFilter, setDateFilter] = useState('')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    customer_id: '',
    product_id: '',
    assigned_user_id: '',
    booking_date: new Date().toISOString().slice(0, 10),
    start_time: '10:00',
    end_time: '11:00',
    price: '0',
    notes: '',
  })

  const bookingsQuery = useQuery({
    queryKey: ['trade', 'bookings', dateFilter],
    queryFn: () => getData<{ data: BookingRow[] }>('/trade/bookings', dateFilter ? { booking_date: dateFilter } : undefined),
  })
  const customersQuery = useQuery({
    queryKey: ['trade', 'bk-customers'],
    queryFn: () => getData<{ data?: SimpleOption[] } | SimpleOption[]>('/customers', { per_page: 200 }),
  })
  const productsQuery = useQuery({
    queryKey: ['trade', 'bk-services'],
    queryFn: () => getData<{ data?: SimpleOption[] } | SimpleOption[]>('/products', { per_page: 200 }),
  })
  const staffQuery = useQuery({
    queryKey: ['trade', 'bk-staff'],
    queryFn: () => getData<{ data?: SimpleOption[] } | SimpleOption[]>('/staff', { per_page: 200 }),
  })

  const customers: SimpleOption[] = Array.isArray(customersQuery.data) ? customersQuery.data : (customersQuery.data?.data ?? [])
  const services: SimpleOption[] = Array.isArray(productsQuery.data) ? productsQuery.data : (productsQuery.data?.data ?? [])
  const staff: SimpleOption[] = Array.isArray(staffQuery.data) ? staffQuery.data : (staffQuery.data?.data ?? [])

  const createMut = useMutation({
    mutationFn: () =>
      postData('/trade/bookings', {
        customer_id: form.customer_id ? Number(form.customer_id) : undefined,
        product_id: form.product_id ? Number(form.product_id) : undefined,
        assigned_user_id: form.assigned_user_id ? Number(form.assigned_user_id) : undefined,
        booking_date: form.booking_date,
        start_time: form.start_time,
        end_time: form.end_time,
        price: Number(form.price || 0),
        notes: form.notes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Booking scheduled.')
      setOpen(false)
      qc.invalidateQueries({ queryKey: ['trade', 'bookings'] })
    },
    onError: (e: Error) => toast.error(e.message || 'Could not schedule booking'),
  })

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      patchData(`/trade/bookings/${id}/status`, { status }),
    onSuccess: () => {
      toast.success('Booking status updated.')
      qc.invalidateQueries({ queryKey: ['trade', 'bookings'] })
    },
  })

  const rows = bookingsQuery.data?.data ?? []

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Service Bookings & Schedule"
        description="Schedule client appointments with automatic conflict protection against staff double-booking."
        actions={
          <div className="flex items-center gap-2">
            <Input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="w-40" />
            <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> New Booking</Button>
          </div>
        }
      />

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {rows.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<Calendar className="h-6 w-6" />} title="No bookings scheduled" description="Create a booking to schedule a service slot for your staff." />
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Booking #</th>
                  <th className="px-4 py-3 font-medium">Date & Time</th>
                  <th className="px-4 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 font-medium">Service</th>
                  <th className="px-4 py-3 font-medium">Assigned Staff</th>
                  <th className="px-4 py-3 text-right font-medium">Price</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-mono text-xs text-ink">{b.booking_no}</td>
                    <td className="px-4 py-3 font-medium text-ink">{b.booking_date} · {b.start_time}–{b.end_time}</td>
                    <td className="px-4 py-3 text-muted">{b.customer_name || 'Walk-in'}</td>
                    <td className="px-4 py-3 text-muted">{b.service_name || '—'}</td>
                    <td className="px-4 py-3 text-muted">{b.staff_name || 'Unassigned'}</td>
                    <td className="px-4 py-3 text-right">{currency} {Number(b.price).toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <select
                        value={b.status}
                        onChange={(e) => statusMut.mutate({ id: b.id, status: e.target.value })}
                        className="rounded border border-line bg-surface px-2 py-1 text-xs"
                      >
                        {['pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show'].map((st) => (
                          <option key={st} value={st}>{st.replace('_', ' ')}</option>
                        ))}
                      </select>
                      <Badge variant={b.status === 'completed' ? 'success' : b.status === 'cancelled' ? 'danger' : 'info'} className="ml-2 hidden sm:inline-flex">
                        {b.status.replace('_', ' ')}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Schedule Appointment</DialogTitle></DialogHeader>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createMut.mutate() }}>
            <select value={form.customer_id} onChange={(e) => setForm((f) => ({ ...f, customer_id: e.target.value }))} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <option value="">Client (optional)</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={form.product_id} onChange={(e) => setForm((f) => ({ ...f, product_id: e.target.value }))} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <option value="">Service (optional)</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={form.assigned_user_id} onChange={(e) => setForm((f) => ({ ...f, assigned_user_id: e.target.value }))} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">
              <option value="">Assigned staff (conflict-checked)</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <Input type="date" required value={form.booking_date} onChange={(e) => setForm((f) => ({ ...f, booking_date: e.target.value }))} />
            <div className="grid grid-cols-2 gap-3">
              <Input type="time" required value={form.start_time} onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))} />
              <Input type="time" required value={form.end_time} onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))} />
            </div>
            <Input type="number" step="0.01" min="0" placeholder={`Price (${currency})`} value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} />
            <Input placeholder="Notes" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" loading={createMut.isPending}>Schedule</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
