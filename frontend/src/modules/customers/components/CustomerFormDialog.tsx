import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Textarea,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import type { Customer } from '@/types'
import { customerApi, customerKeys } from '@/modules/customers/api'
import type { CustomerPayload } from '@/modules/customers/types'

const schema = z.object({
  name: z.string().trim().min(2, 'Customer name is required'),
  phone: z
    .string()
    .refine(
      (value) => !value || /^[+()\-\s\d]{6,22}$/.test(value),
      'Enter a valid phone number',
    ),
  email: z
    .string()
    .refine((value) => !value || z.string().email().safeParse(value).success, 'Enter a valid email address'),
  address: z.string(),
  notes: z.string(),
})

type CustomerFormValues = z.infer<typeof schema>

const DEFAULT_VALUES: CustomerFormValues = {
  name: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
}

interface CustomerFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer?: Customer | null
}

export function CustomerFormDialog({ open, onOpenChange, customer }: CustomerFormDialogProps) {
  const queryClient = useQueryClient()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULT_VALUES,
  })

  useEffect(() => {
    if (!open) return
    reset(
      customer
        ? {
            name: customer.name,
            phone: customer.phone ?? '',
            email: customer.email ?? '',
            address: customer.address ?? '',
            notes: customer.notes ?? '',
          }
        : { ...DEFAULT_VALUES },
    )
  }, [open, customer, reset])

  const mutation = useMutation({
    mutationFn: (payload: CustomerPayload) =>
      customer ? customerApi.update(customer.id, payload) : customerApi.create(payload),
    onSuccess: () => {
      toast.success(customer ? 'Customer updated' : 'Customer added')
      queryClient.invalidateQueries({ queryKey: customerKeys.all })
      onOpenChange(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const onSubmit = (values: CustomerFormValues) =>
    mutation.mutate({
      name: values.name.trim(),
      phone: values.phone.trim() || null,
      email: values.email.trim() || null,
      address: values.address.trim() || null,
      notes: values.notes.trim() || null,
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{customer ? 'Edit customer' : 'Add customer'}</DialogTitle>
          <DialogDescription>
            Customer profiles power loyalty points, order history and marketing insights.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField label="Full name" required error={errors.name?.message}>
            <Input placeholder="e.g. Sita Rai" invalid={Boolean(errors.name)} {...register('name')} />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Phone" error={errors.phone?.message}>
              <Input placeholder="+977 98…" inputMode="tel" invalid={Boolean(errors.phone)} {...register('phone')} />
            </FormField>
            <FormField label="Email" error={errors.email?.message}>
              <Input
                type="email"
                placeholder="guest@email.com"
                invalid={Boolean(errors.email)}
                {...register('email')}
              />
            </FormField>
          </div>

          <FormField label="Address" error={errors.address?.message}>
            <Input placeholder="Optional" {...register('address')} />
          </FormField>

          <FormField label="Notes" error={errors.notes?.message} hint="Allergies, preferences or anything the team should know.">
            <Textarea rows={3} placeholder="Optional notes…" {...register('notes')} />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {customer ? 'Save changes' : 'Add customer'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
