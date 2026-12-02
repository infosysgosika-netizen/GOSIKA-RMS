import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Truck } from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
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
  SearchInput,
  StatusBadge,
  Switch,
  type Column,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { PERMISSIONS } from '@/lib/permissions'
import { useAuthStore } from '@/stores/auth-store'
import type { Supplier } from '@/types'
import { inventoryApi } from '../api'

export default function SuppliersPage() {
  const queryClient = useQueryClient()
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SUPPLIER_MANAGE))
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Supplier | null>(null)

  const [name, setName] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [address, setAddress] = useState('')
  const [paymentTerms, setPaymentTerms] = useState('Net 15')
  const [isActive, setIsActive] = useState(true)

  const query = useQuery({
    queryKey: ['inventory', 'suppliers', { search, page }],
    queryFn: () => inventoryApi.listSuppliers({ search: search || undefined, page, per_page: 20 }),
  })

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        contact_person: contactPerson.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        payment_terms: paymentTerms.trim() || undefined,
        is_active: isActive,
      }
      return editTarget
        ? inventoryApi.updateSupplier(editTarget.id, payload)
        : inventoryApi.createSupplier(payload)
    },
    onSuccess: () => {
      toast.success(editTarget ? 'Supplier updated' : 'Supplier added')
      queryClient.invalidateQueries({ queryKey: ['inventory', 'suppliers'] })
      setDialogOpen(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const openCreate = () => {
    setEditTarget(null)
    setName('')
    setContactPerson('')
    setPhone('')
    setEmail('')
    setAddress('')
    setPaymentTerms('Net 15')
    setIsActive(true)
    setDialogOpen(true)
  }

  const openEdit = (supplier: Supplier) => {
    setEditTarget(supplier)
    setName(supplier.name)
    setContactPerson(supplier.contact_person ?? '')
    setPhone(supplier.phone ?? '')
    setEmail(supplier.email ?? '')
    setAddress(supplier.address ?? '')
    setPaymentTerms('Net 15')
    setIsActive(supplier.is_active)
    setDialogOpen(true)
  }

  const columns: Column<Supplier>[] = [
    {
      key: 'name',
      header: 'Supplier',
      cell: (row) => (
        <div>
          <p className="font-medium text-ink">{row.name}</p>
          <p className="text-xs text-muted">{row.contact_person ?? 'No contact person'}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      cell: (row) => (
        <div className="text-xs">
          <p className="text-ink">{row.phone ?? '—'}</p>
          <p className="text-muted">{row.email ?? '—'}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge status={row.is_active ? 'active' : 'inactive'} />,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        canManage ? (
          <Button variant="ghost" size="sm" onClick={() => openEdit(row)}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Suppliers"
        description="Manage vendor contacts, payment terms, and procurement partners."
        actions={
          canManage ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add supplier
            </Button>
          ) : null
        }
      />

      <Card>
        <CardHeader>
          <SearchInput
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
            placeholder="Search supplier name, phone, or email..."
            className="w-72"
          />
        </CardHeader>
        <CardContent className="p-0">
          {query.isError ? (
            <ErrorState
              title="Could not load suppliers"
              description={normalizeApiError(query.error).message}
              onRetry={() => query.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={query.data?.data ?? []}
              loading={query.isLoading}
              rowKey={(row) => row.id}
              emptyIcon={<Truck />}
              emptyTitle="No suppliers yet"
              emptyDescription="Add your food and beverage suppliers to issue purchase orders."
            />
          )}
        </CardContent>
        {query.data?.meta ? <Pagination page={page} meta={query.data.meta} onPageChange={setPage} /> : null}
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editTarget ? 'Edit supplier' : 'Add supplier'}</DialogTitle>
            <DialogDescription>Vendor contact details and billing terms.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              saveMutation.mutate()
            }}
          >
            <FormField label="Supplier name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Contact person">
                <Input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
              </FormField>
              <FormField label="Phone">
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </FormField>
              <FormField label="Email">
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </FormField>
              <FormField label="Payment terms">
                <Input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
              </FormField>
            </div>
            <FormField label="Address">
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </FormField>
            <Switch checked={isActive} onChange={setIsActive} label="Supplier active" />
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saveMutation.isPending}>
                Save supplier
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
