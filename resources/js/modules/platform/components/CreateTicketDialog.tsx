import { useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { LifeBuoy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FormField } from '@/components/ui/form-field'
import { Input, Select, Textarea } from '@/components/ui/input'
import { normalizeApiError } from '@/lib/api/client'
import { titleCase } from '@/lib/utils'
import type { PlatformRestaurant } from '../types'
import { platformApi } from '../api'

const schema = z.object({
  subject: z.string().min(3, 'Give the ticket a clear subject'),
  body: z.string().min(5, 'Describe the issue'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  tenant_id: z.string().optional(),
})

type FormValues = z.infer<typeof schema>

const DEFAULTS: FormValues = { subject: '', body: '', priority: 'medium', tenant_id: '' }

const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const

export function CreateTicketDialog({
  open,
  onOpenChange,
  restaurants,
  restaurantsLoading,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  restaurants: PlatformRestaurant[]
  restaurantsLoading?: boolean
}) {
  const queryClient = useQueryClient()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: DEFAULTS })

  useEffect(() => {
    if (open) reset(DEFAULTS)
  }, [open, reset])

  const create = useMutation({
    mutationFn: (values: FormValues) =>
      platformApi.createTicket({
        subject: values.subject.trim(),
        body: values.body.trim(),
        priority: values.priority,
        tenant_id: values.tenant_id ? Number(values.tenant_id) : undefined,
      }),
    onSuccess: (ticket) => {
      toast.success(`Ticket ${ticket.reference ?? `#${ticket.id}`} created`)
      queryClient.invalidateQueries({ queryKey: ['platform', 'support-tickets'] })
      onOpenChange(false)
    },
    onError: (error) => {
      const normalized = normalizeApiError(error)
      let mapped = false
      Object.entries(normalized.errors).forEach(([field, messages]) => {
        if (field in DEFAULTS) {
          setError(field as keyof FormValues, { message: messages[0] })
          mapped = true
        }
      })
      if (!mapped) toast.error(normalized.message)
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LifeBuoy className="h-4 w-4 text-forest" /> New support ticket
          </DialogTitle>
          <DialogDescription>
            Log an issue on behalf of a restaurant or record an internal platform request.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit((values) => create.mutate(values))} className="space-y-4" noValidate>
          <FormField label="Subject" htmlFor="ticket-subject" required error={errors.subject?.message}>
            <Input
              id="ticket-subject"
              placeholder="Brief summary of the issue"
              invalid={Boolean(errors.subject)}
              {...register('subject')}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Restaurant" htmlFor="ticket-restaurant" hint="Leave blank for a general ticket.">
              <Select
                id="ticket-restaurant"
                disabled={restaurantsLoading}
                {...register('tenant_id')}
              >
                <option value="">{restaurantsLoading ? 'Loading restaurants…' : 'No restaurant'}</option>
                {restaurants.map((restaurant) => (
                  <option key={restaurant.id} value={restaurant.id}>
                    {restaurant.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Priority" htmlFor="ticket-new-priority" required error={errors.priority?.message}>
              <Select id="ticket-new-priority" {...register('priority')}>
                {PRIORITIES.map((value) => (
                  <option key={value} value={value}>
                    {titleCase(value)}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <FormField label="Description" htmlFor="ticket-body" required error={errors.body?.message}>
            <Textarea
              id="ticket-body"
              placeholder="What happened, who is affected, and what has been tried?"
              invalid={Boolean(errors.body)}
              {...register('body')}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={create.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending}>
              Create ticket
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
