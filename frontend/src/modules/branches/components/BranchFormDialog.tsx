import { useEffect } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type Resolver } from 'react-hook-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, FormField, Input, Switch, Textarea } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import type { Branch } from '@/types'
import { branchesApi } from '../api'
import type { BranchFormValues } from '../types'

const schema = z.object({
  name: z.string().min(1, 'Branch name is required'),
  code: z.string().min(1, 'Branch code is required').max(20, 'Code is too long'),
  phone: z.string().optional().default(''),
  email: z.string().email('Enter a valid email').or(z.literal('')).optional().default(''),
  address: z.string().optional().default(''),
  city: z.string().optional().default(''),
  opening_hours: z.string().optional().default(''),
  is_active: z.boolean().default(true),
})

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  branch?: Branch | null
}

function toValues(branch?: Branch | null): BranchFormValues {
  return {
    name: branch?.name ?? '',
    code: branch?.code ?? '',
    phone: branch?.phone ?? '',
    email: branch?.email ?? '',
    address: branch?.address ?? '',
    city: branch?.city ?? '',
    opening_hours: branch?.opening_hours ?? '',
    is_active: branch?.is_active ?? true,
  }
}

export function BranchFormDialog({ open, onOpenChange, branch }: Props) {
  const queryClient = useQueryClient()
  const form = useForm<BranchFormValues>({
    resolver: zodResolver(schema) as unknown as Resolver<BranchFormValues>,
    defaultValues: toValues(branch),
  })

  useEffect(() => {
    if (open) form.reset(toValues(branch))
  }, [open, branch, form])

  const mutation = useMutation({
    mutationFn: (values: BranchFormValues) =>
      branch ? branchesApi.update(branch.id, values) : branchesApi.create(values),
    onSuccess: () => {
      toast.success(branch ? 'Branch updated' : 'Branch created')
      queryClient.invalidateQueries({ queryKey: ['branches'] })
      onOpenChange(false)
    },
    onError: (error) => {
      const normalized = normalizeApiError(error)
      Object.entries(normalized.errors ?? {}).forEach(([field, messages]) => {
        if (field in form.getValues()) {
          form.setError(field as keyof BranchFormValues, { message: messages?.[0] })
        }
      })
      toast.error(normalized.message)
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{branch ? 'Edit branch' : 'Add branch'}</DialogTitle>
          <DialogDescription>
            {branch ? 'Update branch details and operating information.' : 'Create a new branch location for your restaurant.'}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Branch name" required error={form.formState.errors.name?.message}>
              <Input {...form.register('name')} invalid={!!form.formState.errors.name} placeholder="e.g. Thamel" />
            </FormField>
            <FormField label="Code" required error={form.formState.errors.code?.message}>
              <Input {...form.register('code')} invalid={!!form.formState.errors.code} placeholder="e.g. THM" />
            </FormField>
            <FormField label="Phone" error={form.formState.errors.phone?.message}>
              <Input {...form.register('phone')} placeholder="+977..." />
            </FormField>
            <FormField label="Email" error={form.formState.errors.email?.message}>
              <Input type="email" {...form.register('email')} invalid={!!form.formState.errors.email} placeholder="branch@restaurant.com" />
            </FormField>
            <FormField label="City" error={form.formState.errors.city?.message}>
              <Input {...form.register('city')} placeholder="Kathmandu" />
            </FormField>
            <FormField label="Opening hours" error={form.formState.errors.opening_hours?.message}>
              <Input {...form.register('opening_hours')} placeholder="Sun-Fri, 10:00 AM - 10:00 PM" />
            </FormField>
          </div>
          <FormField label="Address" error={form.formState.errors.address?.message}>
            <Textarea {...form.register('address')} rows={3} placeholder="Street, area, landmark" />
          </FormField>
          <div className="rounded-lg border border-line bg-[#FBFCFA] p-4">
            <Switch
              checked={form.watch('is_active')}
              onChange={(checked) => form.setValue('is_active', checked, { shouldDirty: true })}
              label="Branch active"
              description="Inactive branches are hidden from normal operations."
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending}>{branch ? 'Save changes' : 'Create branch'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
