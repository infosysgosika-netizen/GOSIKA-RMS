import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Building2 } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import { ImageUploadField } from '@/components/media/ImageUploadField'
import { normalizeApiError } from '@/lib/api/client'
import { isValidImageReference } from '@/modules/media/validation'
import { platformApi } from '../api'
import type { PlatformRestaurant, UpdateRestaurantPayload } from '../types'

const schema = z.object({
  name: z.string().min(2, 'Restaurant name is required'),
  owner_name: z.string().min(2, 'Owner name is required'),
  owner_email: z.string().min(1, 'Email is required').email('Enter a valid email address'),
  phone: z.string(),
  city: z.string(),
  logo_url: z.string().refine(isValidImageReference, 'Upload a valid restaurant logo.'),
})

type FormValues = z.infer<typeof schema>

export function EditRestaurantDialog({
  restaurant,
  open,
  onOpenChange,
}: {
  restaurant: PlatformRestaurant | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [logoUploading, setLogoUploading] = useState(false)
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  useEffect(() => {
    if (open && restaurant) {
      reset({
        name: restaurant.name,
        owner_name: restaurant.owner_name,
        owner_email: restaurant.owner_email,
        phone: restaurant.phone ?? '',
        city: restaurant.city ?? '',
        logo_url: restaurant.logo_url ?? '',
      })
    }
  }, [open, restaurant, reset])

  const update = useMutation({
    mutationFn: (values: FormValues) => {
      if (!restaurant) throw new Error('Select a restaurant to edit.')

      const payload: UpdateRestaurantPayload = {
        name: values.name.trim(),
        owner_name: values.owner_name.trim(),
        owner_email: values.owner_email.trim(),
        phone: values.phone.trim() || null,
        city: values.city.trim() || null,
        logo_url: values.logo_url.trim() || null,
      }

      return platformApi.updateRestaurant(restaurant.id, payload)
    },
    onSuccess: (updatedRestaurant) => {
      toast.success(`${updatedRestaurant.name} updated`)
      queryClient.invalidateQueries({ queryKey: ['platform', 'restaurants'] })
      queryClient.invalidateQueries({ queryKey: ['platform', 'restaurants', updatedRestaurant.id] })
      queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] })
      onOpenChange(false)
    },
    onError: (error) => {
      const normalized = normalizeApiError(error)
      let mapped = false
      Object.entries(normalized.errors).forEach(([field, messages]) => {
        if (field in schema.shape) {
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
            <Building2 className="h-4 w-4 text-forest" /> Edit restaurant
          </DialogTitle>
          <DialogDescription>
            Update the restaurant and its primary owner contact details.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit((values) => update.mutate(values))} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Restaurant name"
              htmlFor="edit-restaurant-name"
              required
              error={errors.name?.message}
              className="sm:col-span-2"
            >
              <Input
                id="edit-restaurant-name"
                invalid={Boolean(errors.name)}
                {...register('name')}
              />
            </FormField>
            <FormField label="Owner name" htmlFor="edit-owner-name" required error={errors.owner_name?.message}>
              <Input
                id="edit-owner-name"
                invalid={Boolean(errors.owner_name)}
                {...register('owner_name')}
              />
            </FormField>
            <FormField label="Owner email" htmlFor="edit-owner-email" required error={errors.owner_email?.message}>
              <Input
                id="edit-owner-email"
                type="email"
                invalid={Boolean(errors.owner_email)}
                {...register('owner_email')}
              />
            </FormField>
            <FormField label="Phone" htmlFor="edit-phone" error={errors.phone?.message}>
              <Input id="edit-phone" {...register('phone')} />
            </FormField>
            <FormField label="City" htmlFor="edit-city" error={errors.city?.message}>
              <Input id="edit-city" {...register('city')} />
            </FormField>
            <Controller
              control={control}
              name="logo_url"
              render={({ field }) => (
                <ImageUploadField
                  label="Restaurant logo"
                  folder="logos"
                  previewName={restaurant?.name ?? ''}
                  value={field.value}
                  onChange={field.onChange}
                  onUploadingChange={setLogoUploading}
                  uploadEndpoint={restaurant ? `/platform/restaurants/${restaurant.id}/uploads` : undefined}
                  error={errors.logo_url?.message}
                  disabled={!restaurant || update.isPending}
                  className="sm:col-span-2"
                />
              )}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={update.isPending || logoUploading}
            >
              Cancel
            </Button>
            <Button type="submit" loading={update.isPending} disabled={logoUploading}>
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
