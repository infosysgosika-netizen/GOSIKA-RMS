import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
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
  Switch,
  Textarea,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import type { Category } from '@/types'
import { categoryApi, categoryKeys } from '@/modules/categories/api'
import type { CategoryPayload } from '@/modules/categories/types'
import { CategoryThumb } from '@/modules/categories/components/CategoryThumb'

const schema = z.object({
  name: z.string().trim().min(2, 'Category name is required'),
  description: z.string(),
  image_url: z
    .string()
    .refine((value) => !value || /^https?:\/\/.+/i.test(value), 'Enter a valid image URL (https://…)'),
  sort_order: z.number().int('Use a whole number').min(0, 'Must be zero or more'),
  is_active: z.boolean(),
})

type CategoryFormValues = z.infer<typeof schema>

const DEFAULT_VALUES: CategoryFormValues = {
  name: '',
  description: '',
  image_url: '',
  sort_order: 0,
  is_active: true,
}

function toFormValues(category?: Category | null): CategoryFormValues {
  if (!category) return { ...DEFAULT_VALUES }
  return {
    name: category.name,
    description: category.description ?? '',
    image_url: category.image_url ?? '',
    sort_order: Number(category.sort_order),
    is_active: Boolean(category.is_active),
  }
}

interface CategoryFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  category?: Category | null
}

export function CategoryFormDialog({ open, onOpenChange, category }: CategoryFormDialogProps) {
  const queryClient = useQueryClient()
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULT_VALUES,
  })

  const imageUrl = watch('image_url')
  const name = watch('name')

  useEffect(() => {
    if (open) reset(toFormValues(category))
  }, [open, category, reset])

  const mutation = useMutation({
    mutationFn: (payload: CategoryPayload) =>
      category ? categoryApi.update(category.id, payload) : categoryApi.create(payload),
    onSuccess: () => {
      toast.success(category ? 'Category updated' : 'Category created')
      queryClient.invalidateQueries({ queryKey: categoryKeys.all })
      queryClient.invalidateQueries({ queryKey: ['products'] })
      onOpenChange(false)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const onSubmit = (values: CategoryFormValues) =>
    mutation.mutate({
      name: values.name.trim(),
      description: values.description.trim() || null,
      image_url: values.image_url.trim() || null,
      sort_order: values.sort_order,
      is_active: values.is_active,
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{category ? 'Edit category' : 'Add category'}</DialogTitle>
          <DialogDescription>
            Group menu items so guests and staff can navigate the menu quickly.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField label="Category name" required error={errors.name?.message}>
            <Input placeholder="e.g. Starters" invalid={Boolean(errors.name)} {...register('name')} />
          </FormField>

          <FormField label="Description" error={errors.description?.message}>
            <Textarea rows={2} placeholder="Optional short description…" {...register('description')} />
          </FormField>

          <FormField
            label="Image URL"
            error={errors.image_url?.message}
            hint="Leave empty to use a coloured initial."
          >
            <div className="flex items-center gap-3">
              <CategoryThumb name={name || '?'} src={imageUrl || null} size="lg" />
              <Input
                placeholder="https://…"
                invalid={Boolean(errors.image_url)}
                className="flex-1"
                {...register('image_url')}
              />
            </div>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Sort order" error={errors.sort_order?.message} hint="Lower numbers appear first">
              <Input
                type="number"
                min={0}
                step={1}
                invalid={Boolean(errors.sort_order)}
                {...register('sort_order', { valueAsNumber: true })}
              />
            </FormField>
            <div className="flex items-end pb-1">
              <Controller
                control={control}
                name="is_active"
                render={({ field }) => (
                  <Switch
                    checked={field.value}
                    onChange={field.onChange}
                    label="Active"
                    description="Visible in POS and menu"
                  />
                )}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {category ? 'Save changes' : 'Create category'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
