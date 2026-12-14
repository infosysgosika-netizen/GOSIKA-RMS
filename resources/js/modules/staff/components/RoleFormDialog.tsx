import { useEffect } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type Resolver } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, FormField, Input, Textarea } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { slugify } from '@/lib/utils'
import { rolesApi } from '../api'
import type { RoleFormValues } from '../types'

const schema = z.object({
  name: z.string().min(1, 'Role name is required'),
  slug: z.string().min(1, 'Slug is required'),
  description: z.string().optional().default(''),
  permissions: z.array(z.string()).min(1, 'Select at least one permission'),
})

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function RoleFormDialog({ open, onOpenChange }: Props) {
  const queryClient = useQueryClient()
  const permissionsQuery = useQuery({
    queryKey: ['permissions'],
    queryFn: rolesApi.permissions,
    enabled: open,
  })
  const form = useForm<RoleFormValues>({ resolver: zodResolver(schema) as unknown as Resolver<RoleFormValues>, defaultValues: { name: '', slug: '', description: '', permissions: [] } })
  const permissionGroups = Array.isArray(permissionsQuery.data)
    ? permissionsQuery.data
    : Object.entries(permissionsQuery.data ?? {}).map(([module, permissions]) => ({
        module,
        permissions: permissions.map((key) => ({ key, label: key })),
      }))

  useEffect(() => {
    if (open) form.reset({ name: '', slug: '', description: '', permissions: [] })
  }, [open, form])

  const name = form.watch('name')
  const selectedPermissions = form.watch('permissions')
  useEffect(() => {
    if (!open) return
    if (!form.getFieldState('slug').isDirty) form.setValue('slug', slugify(name || ''))
  }, [name, open, form])

  const mutation = useMutation({
    mutationFn: (values: RoleFormValues) => rolesApi.create(values),
    onSuccess: () => {
      toast.success('Role created')
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      onOpenChange(false)
    },
    onError: (error) => {
      const normalized = normalizeApiError(error)
      Object.entries(normalized.errors ?? {}).forEach(([field, messages]) => {
        if (field in form.getValues()) form.setError(field as keyof RoleFormValues, { message: messages?.[0] })
      })

      toast.error(normalized.message)
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create custom role</DialogTitle>
          <DialogDescription>Define a role and select its permissions before creating it. You can assign the role to staff from the Users page.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
          <FormField label="Role name" required error={form.formState.errors.name?.message}>
            <Input {...form.register('name')} invalid={!!form.formState.errors.name} placeholder="e.g. Floor Supervisor" />
          </FormField>
          <FormField label="Slug" required error={form.formState.errors.slug?.message}>
            <Input {...form.register('slug')} invalid={!!form.formState.errors.slug} placeholder="floor-supervisor" />
          </FormField>
          <FormField label="Description" error={form.formState.errors.description?.message}>
            <Textarea {...form.register('description')} rows={3} placeholder="What this role is responsible for" />
          </FormField>
          <FormField label="Permissions" required error={form.formState.errors.permissions?.message}>
            <div className="max-h-64 space-y-3 overflow-y-auto rounded-lg border border-line p-3">
              {permissionGroups.map((group) => {
                const keys = group.permissions.map((permission) => permission.key)
                const allChecked = keys.length > 0 && keys.every((key) => selectedPermissions.includes(key))
                return (
                  <section key={group.module} className="rounded-lg border border-line">
                    <label className="flex items-center justify-between gap-3 border-b border-line bg-canvas px-3 py-2 text-sm font-semibold text-ink">
                      {group.module}
                      <span className="inline-flex items-center gap-2 text-xs font-normal text-muted">
                        All
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[#C91D24]"
                          checked={allChecked}
                          onChange={() => {
                            const next = allChecked
                              ? selectedPermissions.filter((permission) => !keys.includes(permission))
                              : [...new Set([...selectedPermissions, ...keys])]
                            form.setValue('permissions', next, { shouldDirty: true, shouldValidate: true })
                          }}
                        />
                      </span>
                    </label>
                    <div className="grid gap-1 p-2 sm:grid-cols-2">
                      {group.permissions.map((permission) => (
                        <label key={permission.key} className="flex items-center gap-2 rounded-md p-2 text-sm text-ink hover:bg-canvas">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[#C91D24]"
                            checked={selectedPermissions.includes(permission.key)}
                            onChange={() => {
                              const next = selectedPermissions.includes(permission.key)
                                ? selectedPermissions.filter((key) => key !== permission.key)
                                : [...selectedPermissions, permission.key]
                              form.setValue('permissions', next, { shouldDirty: true, shouldValidate: true })
                            }}
                          />
                          {permission.label}
                        </label>
                      ))}
                    </div>
                  </section>
                )
              })}
              {permissionsQuery.isLoading ? <p className="text-xs text-muted">Loading permissions…</p> : null}
              {permissionsQuery.isError ? <p className="text-xs text-danger">Could not load permissions. Close and reopen the form to retry.</p> : null}
            </div>
          </FormField>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} disabled={permissionsQuery.isLoading || permissionsQuery.isError}>Create role</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
