import { useEffect } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, type Resolver } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Bell, CreditCard, QrCode, Receipt, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button, ErrorState, FormField, Input, PageHeader, Select, Switch, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '@/components/ui'
import { useAuthStore } from '@/stores/auth-store'
import { PERMISSIONS } from '@/lib/permissions'
import { normalizeApiError } from '@/lib/api/client'
import { ImageUploadField } from '@/components/media/ImageUploadField'
import { isValidImageReference } from '@/modules/media/validation'
import { settingsApi } from '../api'
import type { NotificationSettings, QrSettings, ReceiptSettings, RestaurantSettings, SettingsResponse, TaxSettings } from '../types'
import { SettingsSection } from '../components/SettingsSection'
import { EsewaGatewaySettings } from '@/components/payments/EsewaGatewaySettings'

const restaurantSchema = z.object({
  name: z.string().min(1, 'Business name is required'),
  logo_url: z.string().refine(isValidImageReference, 'Upload a valid logo image.').optional().default(''),
  phone: z.string().optional().default(''),
  email: z.string().email('Enter a valid email').or(z.literal('')).optional().default(''),
  address: z.string().optional().default(''),
  currency: z.string().min(1, 'Currency is required'),
  timezone: z.string().min(1, 'Timezone is required'),
})

const receiptSchema = z.object({
  header: z.string().optional().default(''),
  footer: z.string().optional().default(''),
  show_logo: z.boolean().default(true),
  show_tax: z.boolean().default(true),
  paper_size: z.enum(['58mm', '80mm', 'A4']),
})

const taxSchema = z.object({
  tax_inclusive: z.boolean().default(false),
  default_tax_percent: z.coerce.number().min(0, 'Must be 0 or more').max(100, 'Cannot exceed 100'),
  service_charge_percent: z.coerce.number().min(0, 'Must be 0 or more').max(100, 'Cannot exceed 100'),
})

const qrSchema = z.object({
  enabled: z.boolean().default(false),
  payment_options: z.array(z.string()).default([]),
  require_customer_phone: z.boolean().default(false),
})

const notificationSchema = z.object({
  email_notifications: z.boolean().default(true),
  in_app_notifications: z.boolean().default(true),
  order_notifications: z.boolean().default(true),
  inventory_notifications: z.boolean().default(true),
})

const PAYMENT_OPTIONS = ['cash', 'card', 'esewa', 'khalti', 'fonepay']

function defaults(): SettingsResponse {
  return {
    restaurant: { name: '', logo_url: '', phone: '', email: '', address: '', currency: 'NPR', timezone: 'Asia/Kathmandu' },
    receipt: { header: '', footer: '', show_logo: true, show_tax: true, paper_size: '80mm' },
    tax: { tax_inclusive: false, default_tax_percent: 13, service_charge_percent: 0 },
    qr: { enabled: false, payment_options: ['cash'], require_customer_phone: false },
    notifications: { email_notifications: true, in_app_notifications: true, order_notifications: true, inventory_notifications: true },
  }
}

export default function SettingsPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SETTINGS_MANAGE))
  const enabledModules = (user?.tenant as { enabled_modules?: string[] } | null | undefined)?.enabled_modules ?? ['restaurant']
  const isRestaurant = enabledModules.includes('restaurant')
  const entityLabel = isRestaurant ? 'Restaurant' : 'Business'
  const query = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get })

  const mutation = useMutation({
    mutationFn: settingsApi.update,
    onSuccess: (data) => {
      queryClient.setQueryData(['settings'], data)
      toast.success('Settings saved')
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const data = { ...defaults(), ...(query.data ?? {}) }

  const restaurantForm = useForm<RestaurantSettings>({ resolver: zodResolver(restaurantSchema) as unknown as Resolver<RestaurantSettings>, defaultValues: data.restaurant })
  const receiptForm = useForm<ReceiptSettings>({ resolver: zodResolver(receiptSchema) as unknown as Resolver<ReceiptSettings>, defaultValues: data.receipt })
  const taxForm = useForm<TaxSettings>({ resolver: zodResolver(taxSchema) as unknown as Resolver<TaxSettings>, defaultValues: data.tax })
  const qrForm = useForm<QrSettings>({ resolver: zodResolver(qrSchema) as unknown as Resolver<QrSettings>, defaultValues: data.qr })
  const notificationForm = useForm<NotificationSettings>({ resolver: zodResolver(notificationSchema) as unknown as Resolver<NotificationSettings>, defaultValues: data.notifications })

  useEffect(() => {
    if (!query.data) return
    const merged = { ...defaults(), ...query.data }
    restaurantForm.reset(merged.restaurant)
    receiptForm.reset(merged.receipt)
    taxForm.reset(merged.tax)
    qrForm.reset(merged.qr)
    notificationForm.reset(merged.notifications)
  }, [query.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = (section: string, values: unknown) => mutation.mutate({ [section]: values } as any)

  if (query.isError) {
    return (
      <div className="page-container">
        <PageHeader title="Settings" description={`Configure your ${entityLabel.toLowerCase()} workspace.`} />
        <ErrorState title="Could not load settings" description={normalizeApiError(query.error).message} onRetry={() => query.refetch()} />
      </div>
    )
  }

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Settings"
        description={
          isRestaurant
            ? 'Manage restaurant profile, receipts, taxes, QR ordering, payment methods, and notifications.'
            : 'Manage business profile, receipts, taxes, payment methods, and notifications.'
        }
      />

      <Tabs defaultValue="restaurant" className="space-y-4">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="restaurant"><Building2 className="h-4 w-4" /> {entityLabel}</TabsTrigger>
          <TabsTrigger value="receipt"><Receipt className="h-4 w-4" /> Receipt</TabsTrigger>
          <TabsTrigger value="tax"><CreditCard className="h-4 w-4" /> Tax & charges</TabsTrigger>
          {isRestaurant ? (
            <TabsTrigger value="qr"><QrCode className="h-4 w-4" /> QR ordering</TabsTrigger>
          ) : null}
          <TabsTrigger value="payments"><CreditCard className="h-4 w-4" /> Payment methods</TabsTrigger>
          <TabsTrigger value="notifications"><Bell className="h-4 w-4" /> Notifications</TabsTrigger>
        </TabsList>

        <TabsContent value="restaurant">
          <form onSubmit={restaurantForm.handleSubmit((values) => save('restaurant', values))}>
            <SettingsSection title={`${entityLabel} profile`} description="Basic information used across receipts, reports, and customer-facing pages." footer={canManage ? <Button type="submit" loading={mutation.isPending}><Save className="h-4 w-4" /> Save profile</Button> : undefined}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label={`${entityLabel} name`} required error={restaurantForm.formState.errors.name?.message}><Input {...restaurantForm.register('name')} disabled={!canManage} invalid={!!restaurantForm.formState.errors.name} /></FormField>
                <Controller
                  control={restaurantForm.control}
                  name="logo_url"
                  render={({ field }) => (
                    <ImageUploadField
                      label={`${entityLabel} logo`}
                      folder="logos"
                      previewName={restaurantForm.watch('name')}
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      error={restaurantForm.formState.errors.logo_url?.message}
                      disabled={!canManage}
                    />
                  )}
                />
                <FormField label="Phone" error={restaurantForm.formState.errors.phone?.message}><Input {...restaurantForm.register('phone')} disabled={!canManage} /></FormField>
                <FormField label="Email" error={restaurantForm.formState.errors.email?.message}><Input type="email" {...restaurantForm.register('email')} disabled={!canManage} invalid={!!restaurantForm.formState.errors.email} /></FormField>
                <FormField label="Currency" required error={restaurantForm.formState.errors.currency?.message}><Input {...restaurantForm.register('currency')} disabled={!canManage} /></FormField>
                <FormField label="Timezone" required error={restaurantForm.formState.errors.timezone?.message}><Input {...restaurantForm.register('timezone')} disabled={!canManage} /></FormField>
              </div>
              <FormField label="Address" error={restaurantForm.formState.errors.address?.message}><Textarea {...restaurantForm.register('address')} disabled={!canManage} rows={3} /></FormField>
            </SettingsSection>
          </form>
        </TabsContent>

        <TabsContent value="receipt">
          <form onSubmit={receiptForm.handleSubmit((values) => save('receipt', values))}>
            <SettingsSection title="Receipt settings" description="Control how receipts appear for printed and digital bills." footer={canManage ? <Button type="submit" loading={mutation.isPending}><Save className="h-4 w-4" /> Save receipt settings</Button> : undefined}>
              <FormField label="Receipt header"><Textarea {...receiptForm.register('header')} disabled={!canManage} rows={3} placeholder={isRestaurant ? 'Thank you for dining with us' : 'Your business name / header'} /></FormField>
              <FormField label="Receipt footer"><Textarea {...receiptForm.register('footer')} disabled={!canManage} rows={3} placeholder="Please visit again" /></FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Paper size"><Select {...receiptForm.register('paper_size')} disabled={!canManage}><option value="58mm">58mm</option><option value="80mm">80mm</option><option value="A4">A4</option></Select></FormField>
              </div>
              <div className="space-y-3 rounded-lg border border-line bg-[#FBFCFA] p-4">
                <Switch checked={receiptForm.watch('show_logo')} onChange={(v) => receiptForm.setValue('show_logo', v, { shouldDirty: true })} disabled={!canManage} label="Show logo on receipt" />
                <Switch checked={receiptForm.watch('show_tax')} onChange={(v) => receiptForm.setValue('show_tax', v, { shouldDirty: true })} disabled={!canManage} label="Show tax breakdown" />
              </div>
            </SettingsSection>
          </form>
        </TabsContent>

        <TabsContent value="tax">
          <form onSubmit={taxForm.handleSubmit((values) => save('tax', values))}>
            <SettingsSection title="Tax & charges" description="Configure default tax behavior and service charges applied to orders." footer={canManage ? <Button type="submit" loading={mutation.isPending}><Save className="h-4 w-4" /> Save tax settings</Button> : undefined}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Default tax %" error={taxForm.formState.errors.default_tax_percent?.message}><Input type="number" step="0.01" {...taxForm.register('default_tax_percent')} disabled={!canManage} /></FormField>
                <FormField label="Service charge %" error={taxForm.formState.errors.service_charge_percent?.message}><Input type="number" step="0.01" {...taxForm.register('service_charge_percent')} disabled={!canManage} /></FormField>
              </div>
              <div className="rounded-lg border border-line bg-[#FBFCFA] p-4">
                <Switch checked={taxForm.watch('tax_inclusive')} onChange={(v) => taxForm.setValue('tax_inclusive', v, { shouldDirty: true })} disabled={!canManage} label="Prices are tax inclusive" description="When enabled, item prices already include tax." />
              </div>
            </SettingsSection>
          </form>
        </TabsContent>

        <TabsContent value="qr">
          <form onSubmit={qrForm.handleSubmit((values) => save('qr', values))}>
            <SettingsSection title="QR ordering" description="Configure customer self-ordering and payment options for QR menus." footer={canManage ? <Button type="submit" loading={mutation.isPending}><Save className="h-4 w-4" /> Save QR settings</Button> : undefined}>
              <div className="rounded-lg border border-line bg-[#FBFCFA] p-4 space-y-3">
                <Switch checked={qrForm.watch('enabled')} onChange={(v) => qrForm.setValue('enabled', v, { shouldDirty: true })} disabled={!canManage} label="Enable QR ordering" description="Allow customers to place orders from QR menus." />
                <Switch checked={qrForm.watch('require_customer_phone')} onChange={(v) => qrForm.setValue('require_customer_phone', v, { shouldDirty: true })} disabled={!canManage} label="Require customer phone" description="Collect phone number before accepting QR orders." />
              </div>
              <FormField label="Payment options">
                <div className="grid gap-2 rounded-lg border border-line bg-[#FBFCFA] p-3 sm:grid-cols-3">
                  {PAYMENT_OPTIONS.map((option) => {
                    const checked = qrForm.watch('payment_options').includes(option)
                    return (
                      <label key={option} className="flex items-center gap-2 text-sm capitalize text-ink">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[#C91D24]"
                          checked={checked}
                          disabled={!canManage}
                          onChange={() => {
                            const current = qrForm.getValues('payment_options')
                            const next = checked ? current.filter((x) => x !== option) : [...current, option]
                            qrForm.setValue('payment_options', next, { shouldDirty: true })
                          }}
                        />
                        {option}
                      </label>
                    )
                  })}
                </div>
              </FormField>
            </SettingsSection>
          </form>
        </TabsContent>

        <TabsContent value="payments" className="space-y-4">
          <form onSubmit={qrForm.handleSubmit((values) => save('qr', values))}>
            <SettingsSection
              title="POS payment methods"
              description="Choose which payment methods appear during POS checkout."
              footer={
                canManage ? (
                  <Button type="submit" loading={mutation.isPending}>
                    <Save className="h-4 w-4" /> Save payment options
                  </Button>
                ) : undefined
              }
            >
              <div className="grid gap-2 rounded-lg border border-line bg-[#FBFCFA] p-3 sm:grid-cols-3">
                {PAYMENT_OPTIONS.map((option) => {
                  const checked = qrForm.watch('payment_options').includes(option)
                  return (
                    <label key={option} className="flex items-center gap-2 text-sm capitalize text-ink">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[#C91D24]"
                        checked={checked}
                        disabled={!canManage}
                        onChange={() => {
                          const current = qrForm.getValues('payment_options')
                          const next = checked ? current.filter((x) => x !== option) : [...current, option]
                          qrForm.setValue('payment_options', next, { shouldDirty: true })
                        }}
                      />
                      {option}
                    </label>
                  )
                })}
              </div>
            </SettingsSection>
          </form>
          <EsewaGatewaySettings endpoint="/settings/payment-gateways/esewa" editable={canManage} />
        </TabsContent>

        <TabsContent value="notifications">
          <form onSubmit={notificationForm.handleSubmit((values) => save('notifications', values))}>
            <SettingsSection title="Notification preferences" description="Choose which notifications are sent to your team." footer={canManage ? <Button type="submit" loading={mutation.isPending}><Save className="h-4 w-4" /> Save notification settings</Button> : undefined}>
              <div className="space-y-3 rounded-lg border border-line bg-[#FBFCFA] p-4">
                <Switch checked={notificationForm.watch('email_notifications')} onChange={(v) => notificationForm.setValue('email_notifications', v, { shouldDirty: true })} disabled={!canManage} label="Email notifications" description="Send important updates by email." />
                <Switch checked={notificationForm.watch('in_app_notifications')} onChange={(v) => notificationForm.setValue('in_app_notifications', v, { shouldDirty: true })} disabled={!canManage} label="In-app notifications" description="Show notifications inside GOSIKA." />
                <Switch checked={notificationForm.watch('order_notifications')} onChange={(v) => notificationForm.setValue('order_notifications', v, { shouldDirty: true })} disabled={!canManage} label="Order notifications" description="New orders, status changes, and cancellations." />
                <Switch checked={notificationForm.watch('inventory_notifications')} onChange={(v) => notificationForm.setValue('inventory_notifications', v, { shouldDirty: true })} disabled={!canManage} label="Inventory notifications" description="Low stock, wastage, and stock movement alerts." />
              </div>
            </SettingsSection>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  )
}
