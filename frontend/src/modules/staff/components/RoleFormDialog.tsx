import { useEffect } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type Resolver } from 'react-hook-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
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
  permissions: z.array(z.string()).default([]),
})

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function RoleFormDialog({ open, onOpenChange }: Props) {
  const queryClient = useQueryClient()
  const form = useForm<RoleFormValues>({ resolver: zodResolver(schema) as unknown as Resolver<RoleFormValues>, defaultValues: { name: '', slug: '', description: '', permissions: [] } })

  useEffect(() => {
    if (open) form.reset({ name: '', slug: '', description: '', permissions: [] })
  }, [open, form])

  const name = form.watch('name')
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
          <DialogDescription>Define a role name and slug. You can assign permissions after creating it.</DialogDescription>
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
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>Create role</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
