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
import { diningAreaApi, diningAreaKeys } from '@/modules/tables/api'
import type { DiningAreaPayload, DiningAreaRecord } from '@/modules/tables/types'

const schema = z.object({
  name: z.string().trim().min(2, 'Area name is required'),
  description: z.string(),
  sort_order: z.number().int('Use a whole number').min(0, 'Must be zero or more'),
})

type DiningAreaFormValues = z.infer<typeof schema>

const DEFAULT_VALUES: DiningAreaFormValues = { name: '', description: '', sort_order: 0 }

interface DiningAreaFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  area?: DiningAreaRecord | null
}

export function DiningAreaFormDialog({ open, onOpenChange, area }: DiningAreaFormDialogProps) {
  const queryClient = useQueryClient()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DiningAreaFormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULT_VALUES,
  })

  useEffect(() => {
    if (!open) return
    reset(
      area
        ? {
            name: area.name,
            description: area.description ?? '',
            sort_order: Number(area.sort_order),
          }
        : { ...DEFAULT_VALUES },
    )
  }, [open, area, reset])

  const mutation = useMutation({
    mutationFn: (payload: DiningAreaPayload) =>
      area ? diningAreaApi.update(area.id, payload) : diningAreaApi.create(payload),
    onSuccess: () => {
      toast.success(area ? 'Dining area updated' : 'Dining area created')
      queryClient.invalidateQueries({ queryKey: diningAreaKeys.all })
      onOpenChange(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const onSubmit = (values: DiningAreaFormValues) =>
    mutation.mutate({
      name: values.name.trim(),
      description: values.description.trim() || null,
      sort_order: values.sort_order,
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{area ? 'Edit dining area' : 'Add dining area'}</DialogTitle>
          <DialogDescription>
            Areas group tables on the floor — for example the main hall, terrace or private room.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField label="Area name" required error={errors.name?.message}>
            <Input placeholder="e.g. Rooftop terrace" invalid={Boolean(errors.name)} {...register('name')} />
          </FormField>
          <FormField label="Description" error={errors.description?.message}>
            <Textarea rows={2} placeholder="Optional note for staff…" {...register('description')} />
          </FormField>
          <FormField label="Sort order" error={errors.sort_order?.message} hint="Lower numbers appear first">
            <Input
              type="number"
              min={0}
              step={1}
              invalid={Boolean(errors.sort_order)}
              {...register('sort_order', { valueAsNumber: true })}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {area ? 'Save changes' : 'Create area'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
