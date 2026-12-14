import { useEffect } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, type Resolver } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { KeyRound } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, FormField, Input, Switch } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { ImageUploadField } from '@/components/media/ImageUploadField'
import { isValidImageReference } from '@/modules/media/validation'
import type { StaffMember } from '@/types'
import { branchesApi } from '@/modules/branches/api'
import { rolesApi, staffApi } from '../api'
import type { StaffUpdateValues } from '../types'

const schema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().min(1, 'Email is required').email('Enter a valid email'),
  phone: z.string().optional().default(''),
  avatar_url: z.string().refine(isValidImageReference, 'Upload a valid staff image.').optional().default(''),
  roles: z.array(z.string()).min(1, 'Select at least one role'),
  branches: z.array(z.number()).min(1, 'Select at least one branch'),
  is_active: z.boolean().default(true),
})

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  staff: StaffMember | null
}

function toValues(staff: StaffMember | null): StaffUpdateValues {
  return {
    name: staff?.name ?? '',
    email: staff?.email ?? '',
    phone: staff?.phone ?? '',
    avatar_url: staff?.avatar_url ?? '',
    roles: staff?.roles ?? [],
    branches: (staff?.branches ?? []).map((b) => b.id),
    is_active: staff?.is_active ?? true,
  }
}

export function StaffEditDialog({ open, onOpenChange, staff }: Props) {
  const queryClient = useQueryClient()
  const rolesQuery = useQuery({ queryKey: ['roles'], queryFn: rolesApi.list, enabled: open })
  const branchesQuery = useQuery({ queryKey: ['branches', 'all'], queryFn: () => branchesApi.list({ per_page: 100 }), enabled: open })
  const form = useForm<StaffUpdateValues>({ resolver: zodResolver(schema) as unknown as Resolver<StaffUpdateValues>, defaultValues: toValues(staff) })

  useEffect(() => {
    if (open) form.reset(toValues(staff))
  }, [open, staff, form])

  const mutation = useMutation({
    mutationFn: (values: StaffUpdateValues) => {
      if (!staff) throw new Error('No staff selected')
      return staffApi.update(staff.id, values)
    },
    onSuccess: () => {
      toast.success('Staff member updated')
      queryClient.invalidateQueries({ queryKey: ['staff'] })
      onOpenChange(false)
    },
    onError: (error) => {
      const normalized = normalizeApiError(error)
      Object.entries(normalized.errors ?? {}).forEach(([field, messages]) => {
        if (field in form.getValues()) form.setError(field as keyof StaffUpdateValues, { message: messages?.[0] })
      })
      toast.error(normalized.message)
    },
  })

  const passwordResetMutation = useMutation({
    mutationFn: () => {
      if (!staff) throw new Error('No staff selected')
      return staffApi.sendPasswordReset(staff.id)
    },
    onSuccess: ({ email }) => toast.success(`Password reset link sent to ${email}`),
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const toggle = <T extends string | number>(field: 'roles' | 'branches', value: T) => {
    const current = form.getValues(field) as T[]
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
    form.setValue(field, next as any, { shouldDirty: true, shouldValidate: true })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Edit staff member</DialogTitle>
          <DialogDescription>Update role assignments, branch access, and account status.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full name" required error={form.formState.errors.name?.message}><Input {...form.register('name')} invalid={!!form.formState.errors.name} /></FormField>
            <FormField label="Email" required error={form.formState.errors.email?.message}><Input type="email" {...form.register('email')} invalid={!!form.formState.errors.email} /></FormField>
            <FormField label="Phone" error={form.formState.errors.phone?.message}><Input {...form.register('phone')} /></FormField>
            <Controller
              control={form.control}
              name="avatar_url"
              render={({ field }) => (
                <ImageUploadField
                  label="Staff avatar"
                  folder="avatars"
                  previewName={form.watch('name')}
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  error={form.formState.errors.avatar_url?.message}
                  className="sm:col-span-2"
                />
              )}
            />
          </div>
          <FormField label="Roles" required error={form.formState.errors.roles?.message as string | undefined}>
            <div className="grid gap-2 rounded-lg border border-line bg-[#FBFCFA] p-3 sm:grid-cols-2">
              {(rolesQuery.data ?? []).map((role) => (
                <label key={role.id} className="flex items-center gap-2 text-sm text-ink">
                  <input type="checkbox" className="h-4 w-4 accent-[#C91D24]" checked={form.watch('roles').includes(role.slug)} onChange={() => toggle('roles', role.slug)} />
                  {role.name}
                </label>
              ))}
            </div>
          </FormField>
          <FormField label="Branches" required error={form.formState.errors.branches?.message as string | undefined}>
            <div className="grid gap-2 rounded-lg border border-line bg-[#FBFCFA] p-3 sm:grid-cols-2">
              {(branchesQuery.data?.data ?? []).map((branch) => (
                <label key={branch.id} className="flex items-center gap-2 text-sm text-ink">
                  <input type="checkbox" className="h-4 w-4 accent-[#C91D24]" checked={form.watch('branches').includes(branch.id)} onChange={() => toggle('branches', branch.id)} />
                  {branch.name}
                </label>
              ))}
            </div>
          </FormField>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-[#FBFCFA] p-4">
            <div>
              <p className="text-sm font-medium text-ink">Password management</p>
              <p className="text-xs text-muted">Send a secure password reset link to this staff member.</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={passwordResetMutation.isPending}
              disabled={!staff || !staff.is_active}
              onClick={() => passwordResetMutation.mutate()}
            >
              <KeyRound className="h-4 w-4" /> Send reset link
            </Button>
          </div>
          <div className="rounded-lg border border-line bg-[#FBFCFA] p-4">
            <Switch checked={form.watch('is_active')} onChange={(checked) => form.setValue('is_active', checked, { shouldDirty: true })} label="Account active" description="Inactive staff cannot sign in or be assigned to operations." />
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
