import { useEffect, useState } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, type Resolver } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, FormField, Input } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { ImageUploadField } from '@/components/media/ImageUploadField'
import { isValidImageReference } from '@/modules/media/validation'
import { staffApi, rolesApi } from '../api'
import { branchesApi } from '@/modules/branches/api'
import type { StaffInviteValues } from '../types'

const schema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().min(1, 'Email is required').email('Enter a valid email'),
  phone: z.string().optional().default(''),
  avatar_url: z.string().refine(isValidImageReference, 'Upload a valid staff image.').optional().default(''),
  roles: z.array(z.string()).min(1, 'Select at least one role'),
  branches: z.array(z.number()).min(1, 'Select at least one branch'),
})

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function StaffInviteDialog({ open, onOpenChange }: Props) {
  const queryClient = useQueryClient()
  const [tempPassword, setTempPassword] = useState<string | null>(null)
  const rolesQuery = useQuery({ queryKey: ['roles'], queryFn: rolesApi.list, enabled: open })
  const branchesQuery = useQuery({ queryKey: ['branches', 'all'], queryFn: () => branchesApi.list({ per_page: 100 }), enabled: open })

  const form = useForm<StaffInviteValues>({
    resolver: zodResolver(schema) as unknown as Resolver<StaffInviteValues>,
    defaultValues: { name: '', email: '', phone: '', avatar_url: '', roles: [], branches: [] },
  })

  useEffect(() => {
    if (open) {
      form.reset({ name: '', email: '', phone: '', avatar_url: '', roles: [], branches: [] })
      setTempPassword(null)
    }
  }, [open, form])

  const mutation = useMutation({
    mutationFn: (values: StaffInviteValues) => staffApi.invite(values),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['staff'] })
      const password = data.temporary_password || data.password
      if (password) {
        setTempPassword(password)
        toast.success('Staff member invited')
      } else {
        toast.success('Staff member invited')
        onOpenChange(false)
      }
    },
    onError: (error) => {
      const normalized = normalizeApiError(error)
      Object.entries(normalized.errors ?? {}).forEach(([field, messages]) => {
        if (field in form.getValues()) form.setError(field as keyof StaffInviteValues, { message: messages?.[0] })
      })
      toast.error(normalized.message)
    },
  })

  const toggleArrayValue = <T extends string | number>(field: 'roles' | 'branches', value: T) => {
    const current = form.getValues(field) as T[]
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
    form.setValue(field, next as any, { shouldDirty: true, shouldValidate: true })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Invite staff member</DialogTitle>
          <DialogDescription>Create a staff account and assign roles and branch access.</DialogDescription>
        </DialogHeader>

        {tempPassword ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-forest/20 bg-soft p-4">
              <p className="text-sm font-semibold text-forest">Temporary password</p>
              <p className="mt-1 text-xs text-muted">Share this password securely with the staff member. They should change it after signing in.</p>
              <div className="mt-3 rounded-lg border border-line bg-surface px-3 py-2 font-mono text-sm text-ink">{tempPassword}</div>
            </div>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Full name" required error={form.formState.errors.name?.message}>
                <Input {...form.register('name')} invalid={!!form.formState.errors.name} />
              </FormField>
              <FormField label="Email" required error={form.formState.errors.email?.message}>
                <Input type="email" {...form.register('email')} invalid={!!form.formState.errors.email} />
              </FormField>
              <FormField label="Phone" error={form.formState.errors.phone?.message}>
                <Input {...form.register('phone')} />
              </FormField>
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
                    <input type="checkbox" className="h-4 w-4 accent-[#C91D24]" checked={form.watch('roles').includes(role.slug)} onChange={() => toggleArrayValue('roles', role.slug)} />
                    <span>{role.name}</span>
                  </label>
                ))}
                {rolesQuery.isLoading ? <p className="text-xs text-muted">Loading roles...</p> : null}
              </div>
            </FormField>

            <FormField label="Branches" required error={form.formState.errors.branches?.message as string | undefined}>
              <div className="grid gap-2 rounded-lg border border-line bg-[#FBFCFA] p-3 sm:grid-cols-2">
                {(branchesQuery.data?.data ?? []).map((branch) => (
                  <label key={branch.id} className="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" className="h-4 w-4 accent-[#C91D24]" checked={form.watch('branches').includes(branch.id)} onChange={() => toggleArrayValue('branches', branch.id)} />
                    <span>{branch.name}</span>
                  </label>
                ))}
                {branchesQuery.isLoading ? <p className="text-xs text-muted">Loading branches...</p> : null}
              </div>
            </FormField>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
              <Button type="submit" loading={mutation.isPending}>Send invite</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
