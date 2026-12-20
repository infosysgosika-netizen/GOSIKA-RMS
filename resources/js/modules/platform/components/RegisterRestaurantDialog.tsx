import { useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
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
import { Input, Select } from '@/components/ui/input'
import { normalizeApiError } from '@/lib/api/client'
import type { SubscriptionPlan } from '@/types'
import type { BusinessType } from '@/modules/business/api'
import { platformApi } from '../api'

const schema = z.object({
  name: z.string().min(2, 'Business name is required'),
  business_type_code: z.string().min(1, 'Select a business category'),
  owner_name: z.string().min(2, 'Owner name is required'),
  owner_email: z.string().min(1, 'Email is required').email('Enter a valid email address'),
  phone: z.string().optional(),
  city: z.string().optional(),
  plan_id: z.string().min(1, 'Select a plan'),
  trial_days: z.number().int().min(0, 'Trial days cannot be negative').max(365, 'Maximum 365 days'),
})

type FormValues = z.infer<typeof schema>

const DEFAULTS: FormValues = {
  name: '',
  business_type_code: 'general_store',
  owner_name: '',
  owner_email: '',
  phone: '',
  city: '',
  plan_id: '',
  trial_days: 14,
}

export function RegisterRestaurantDialog({
  open,
  onOpenChange,
  plans,
  categories = [],
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  plans: SubscriptionPlan[]
  categories?: BusinessType[]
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
      platformApi.createRestaurant({
        name: values.name.trim(),
        business_type_code: values.business_type_code,
        owner_name: values.owner_name.trim(),
        owner_email: values.owner_email.trim(),
        phone: values.phone?.trim() || undefined,
        city: values.city?.trim() || undefined,
        plan_id: Number(values.plan_id),
        trial_days: values.trial_days,
      }),
    onSuccess: (restaurant) => {
      toast.success(`${restaurant.name} registered`)
      queryClient.invalidateQueries({ queryKey: ['platform', 'restaurants'] })
      queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] })
      onOpenChange(false)
    },
    onError: (error) => {
      const normalized = normalizeApiError(error)
      const fieldErrors = normalized.errors
      let mapped = false
      Object.entries(fieldErrors).forEach(([field, messages]) => {
        if (field in DEFAULTS) {
          setError(field as keyof FormValues, { message: messages[0] })
          mapped = true
        }
      })
      if (!mapped) toast.error(normalized.message)
    },
  })

  const onSubmit = (values: FormValues) => create.mutate(values)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-forest" /> Register a business
          </DialogTitle>
          <DialogDescription>
            Creates the business workspace, activates its industry modules, owner account, and trial subscription.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Business name" htmlFor="reg-name" required error={errors.name?.message}>
              <Input
                id="reg-name"
                placeholder="Gosika Mart / Spice Garden"
                invalid={Boolean(errors.name)}
                {...register('name')}
              />
            </FormField>
            <FormField label="Business category" htmlFor="reg-cat" required error={errors.business_type_code?.message}>
              <Select id="reg-cat" invalid={Boolean(errors.business_type_code)} {...register('business_type_code')}>
                {categories.length > 0 ? (
                  categories.map((cat) => (
                    <option key={cat.code} value={cat.code}>
                      {cat.name}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="general_store">General Store</option>
                    <option value="restaurant">Restaurant & Cafe</option>
                    <option value="grocery">Grocery & Supermarket</option>
                    <option value="fashion">Fashion & Clothing</option>
                    <option value="electronics">Electronics & Mobile Shop</option>
                    <option value="wholesale">Wholesale & Distribution</option>
                    <option value="hardware">Hardware & Building Materials</option>
                    <option value="services">Service-Based Business</option>
                  </>
                )}
              </Select>
            </FormField>
            <FormField label="Owner name" htmlFor="reg-owner" required error={errors.owner_name?.message}>
              <Input
                id="reg-owner"
                placeholder="Aarav Sharma"
                invalid={Boolean(errors.owner_name)}
                {...register('owner_name')}
              />
            </FormField>
            <FormField label="Owner email" htmlFor="reg-email" required error={errors.owner_email?.message}>
              <Input
                id="reg-email"
                type="email"
                placeholder="owner@restaurant.com"
                invalid={Boolean(errors.owner_email)}
                {...register('owner_email')}
              />
            </FormField>
            <FormField label="Phone" htmlFor="reg-phone" error={errors.phone?.message}>
              <Input id="reg-phone" placeholder="+977 98…" {...register('phone')} />
            </FormField>
            <FormField label="City" htmlFor="reg-city" error={errors.city?.message}>
              <Input id="reg-city" placeholder="Kathmandu" {...register('city')} />
            </FormField>
            <FormField label="Plan" htmlFor="reg-plan" required error={errors.plan_id?.message}>
              <Select id="reg-plan" invalid={Boolean(errors.plan_id)} {...register('plan_id')}>
                <option value="">Select a plan</option>
                {plans
                  .filter((plan) => plan.is_active)
                  .map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name}
                    </option>
                  ))}
              </Select>
            </FormField>
            <FormField
              label="Trial days"
              htmlFor="reg-trial"
              required
              error={errors.trial_days?.message}
              hint="Trial period before the first invoice."
            >
              <Input
                id="reg-trial"
                type="number"
                min={0}
                max={365}
                invalid={Boolean(errors.trial_days)}
                {...register('trial_days', { valueAsNumber: true })}
              />
            </FormField>
          </div>

          {plans.filter((plan) => plan.is_active).length === 0 ? (
            <p className="rounded-lg border border-warning/25 bg-[#FCF3E3] px-3.5 py-2.5 text-xs text-[#966213]">
              No active plans are available. Create a plan before registering a restaurant.
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={create.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending}>
              Register business
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
