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
  Select,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import type { TableStatus } from '@/types'
import { tableApi, tableKeys, diningAreaKeys } from '@/modules/tables/api'
import type { DiningAreaRecord, TablePayload, TableRecord } from '@/modules/tables/types'

const schema = z.object({
  dining_area_id: z.number().min(1, 'Choose a dining area'),
  number: z.string().trim().min(1, 'Table number is required'),
  name: z.string(),
  capacity: z.number().int('Use a whole number').min(1, 'At least one seat').max(50, 'That seems too many'),
  status: z.enum(['available', 'occupied', 'reserved', 'cleaning']),
})

type TableFormValues = z.infer<typeof schema>

const DEFAULT_VALUES: TableFormValues = {
  dining_area_id: 0,
  number: '',
  name: '',
  capacity: 2,
  status: 'available',
}

interface TableFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  table?: TableRecord | null
  areas: DiningAreaRecord[]
  defaultAreaId?: number
}

export function TableFormDialog({
  open,
  onOpenChange,
  table,
  areas,
  defaultAreaId,
}: TableFormDialogProps) {
  const queryClient = useQueryClient()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TableFormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULT_VALUES,
  })

  useEffect(() => {
    if (!open) return
    reset(
      table
        ? {
            dining_area_id: Number(table.dining_area_id),
            number: table.number,
            name: table.name ?? '',
            capacity: Number(table.capacity),
            status: table.status,
          }
        : { ...DEFAULT_VALUES, dining_area_id: defaultAreaId ?? areas[0]?.id ?? 0 },
    )
  }, [open, table, defaultAreaId, areas, reset])

  const mutation = useMutation({
    mutationFn: (payload: TablePayload) =>
      table ? tableApi.update(table.id, payload) : tableApi.create(payload),
    onSuccess: () => {
      toast.success(table ? 'Table updated' : 'Table added to the floor')
      queryClient.invalidateQueries({ queryKey: tableKeys.all })
      queryClient.invalidateQueries({ queryKey: diningAreaKeys.all })
      onOpenChange(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const onSubmit = (values: TableFormValues) =>
    mutation.mutate({
      dining_area_id: values.dining_area_id,
      number: values.number.trim(),
      name: values.name.trim() || null,
      capacity: values.capacity,
      status: values.status as TableStatus,
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{table ? `Edit table ${table.number}` : 'Add table'}</DialogTitle>
          <DialogDescription>
            Tables appear on the floor plan grouped by dining area.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField label="Dining area" required error={errors.dining_area_id?.message}>
            <Select
              invalid={Boolean(errors.dining_area_id)}
              {...register('dining_area_id', { valueAsNumber: true })}
            >
              <option value={0}>Select a dining area</option>
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </Select>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Table number" required error={errors.number?.message} hint="Shown on receipts and POS">
              <Input placeholder="e.g. 12" invalid={Boolean(errors.number)} {...register('number')} />
            </FormField>
            <FormField label="Label" error={errors.name?.message} hint="Optional friendly name">
              <Input placeholder="e.g. Window table" {...register('name')} />
            </FormField>
            <FormField label="Capacity" required error={errors.capacity?.message}>
              <Input
                type="number"
                min={1}
                step={1}
                invalid={Boolean(errors.capacity)}
                {...register('capacity', { valueAsNumber: true })}
              />
            </FormField>
            <FormField label="Status" error={errors.status?.message}>
              <Select {...register('status')}>
                <option value="available">Available</option>
                <option value="occupied">Occupied</option>
                <option value="reserved">Reserved</option>
                <option value="cleaning">Cleaning</option>
              </Select>
            </FormField>
          </div>

          {areas.length === 0 ? (
            <p className="rounded-lg border border-warning/30 bg-[#FFFBF2] px-3 py-2 text-xs text-[#966213]">
              Create a dining area first so this table has a place on the floor.
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending} disabled={areas.length === 0}>
              {table ? 'Save changes' : 'Add table'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
