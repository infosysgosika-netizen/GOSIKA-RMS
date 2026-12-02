import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, Building2, CreditCard, Mail, Save, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { platformApi } from '../api'
import type { PlatformSettings } from '../types'

const DEFAULT_SETTINGS: PlatformSettings = {
  company: {
    name: 'GOSIKA INFOSYS PVT. LTD.',
    legal_name: 'Gosika Infosys Pvt. Ltd.',
    email: 'support@gosika.com',
    phone: '+977-1-4000000',
    website: 'https://gosika.com',
    address: 'Kathmandu, Nepal',
    city: 'Kathmandu',
    country: 'Nepal',
  },
  subscription_defaults: {
    trial_days: 14,
    grace_period_days: 7,
    billing_cycle: 'monthly',
    currency: 'NPR',
    auto_renew: true,
    prorate_upgrades: true,
  },
  email: {
    from_name: 'GOSIKA RMS',
    from_email: 'billing@gosika.com',
    reply_to: 'support@gosika.com',
    smtp_host: '',
    smtp_port: 587,
    smtp_username: '',
    smtp_password: '',
    encryption: 'tls',
  },
  payments: {
    currency: 'NPR',
    tax_percent: 13,
    invoice_prefix: 'INV',
    auto_generate_invoices: true,
    payment_terms_days: 7,
    accepted_methods: 'bank_transfer, esewa, khalti, fonepay',
  },
  notifications: {
    new_restaurant: true,
    subscription_renewal: true,
    payment_received: true,
    payment_failed: true,
    ticket_created: true,
    weekly_digest: false,
  },
}

export default function PlatformSettingsPage() {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['platform', 'settings'],
    queryFn: platformApi.getSettings,
  })

  const [form, setForm] = useState<PlatformSettings>(DEFAULT_SETTINGS)

  useEffect(() => {
    if (!query.data) return
    setForm({
      company: { ...DEFAULT_SETTINGS.company, ...(query.data.company ?? {}) },
      subscription_defaults: {
        ...DEFAULT_SETTINGS.subscription_defaults,
        ...(query.data.subscription_defaults ?? {}),
      },
      email: { ...DEFAULT_SETTINGS.email, ...(query.data.email ?? {}) },
      payments: { ...DEFAULT_SETTINGS.payments, ...(query.data.payments ?? {}) },
      notifications: { ...DEFAULT_SETTINGS.notifications, ...(query.data.notifications ?? {}) },
    })
  }, [query.data])

  const saveMutation = useMutation({
    mutationFn: (payload: PlatformSettings) => platformApi.updateSettings(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(['platform', 'settings'], updated)
      toast.success('Platform settings saved')
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  if (query.isLoading) {
    return (
      <div className="page-container space-y-6">
        <PageHeader eyebrow="Super Admin" title="Platform settings" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="page-container space-y-6">
        <PageHeader eyebrow="Super Admin" title="Platform settings" />
        <ErrorState
          title="Could not load platform settings"
          description={normalizeApiError(query.error).message}
          onRetry={() => query.refetch()}
        />
      </div>
    )
  }

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Super Admin"
        title="Platform settings"
        description="Configure GOSIKA RMS company identity, subscription defaults, billing rules, and system notifications."
        actions={
          <Button onClick={() => saveMutation.mutate(form)} loading={saveMutation.isPending}>
            <Save className="h-4 w-4" /> Save all changes
          </Button>
        }
      />

      <Tabs defaultValue="company" className="space-y-4">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="company">
            <Building2 className="h-4 w-4" /> Company
          </TabsTrigger>
          <TabsTrigger value="subscription">
            <ShieldCheck className="h-4 w-4" /> Subscriptions
          </TabsTrigger>
          <TabsTrigger value="payments">
            <CreditCard className="h-4 w-4" /> Billing & gateways
          </TabsTrigger>
          <TabsTrigger value="email">
            <Mail className="h-4 w-4" /> Email
          </TabsTrigger>
          <TabsTrigger value="notifications">
            <Bell className="h-4 w-4" /> Notifications
          </TabsTrigger>
        </TabsList>

        <TabsContent value="company">
          <Card>
            <CardHeader>
              <CardTitle>Company profile</CardTitle>
              <CardDescription>Displayed on subscription invoices and platform communications.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <FormField label="Brand name">
                <Input
                  value={form.company.name}
                  onChange={(e) => setForm({ ...form, company: { ...form.company, name: e.target.value } })}
                />
              </FormField>
              <FormField label="Legal entity">
                <Input
                  value={form.company.legal_name ?? ''}
                  onChange={(e) => setForm({ ...form, company: { ...form.company, legal_name: e.target.value } })}
                />
              </FormField>
              <FormField label="Support email">
                <Input
                  type="email"
                  value={form.company.email}
                  onChange={(e) => setForm({ ...form, company: { ...form.company, email: e.target.value } })}
                />
              </FormField>
              <FormField label="Support phone">
                <Input
                  value={form.company.phone ?? ''}
                  onChange={(e) => setForm({ ...form, company: { ...form.company, phone: e.target.value } })}
                />
              </FormField>
              <FormField label="Address">
                <Input
                  value={form.company.address ?? ''}
                  onChange={(e) => setForm({ ...form, company: { ...form.company, address: e.target.value } })}
                />
              </FormField>
              <FormField label="Website">
                <Input
                  value={form.company.website ?? ''}
                  onChange={(e) => setForm({ ...form, company: { ...form.company, website: e.target.value } })}
                />
              </FormField>
            </CardContent>
            <CardFooter className="justify-end">
              <Button onClick={() => saveMutation.mutate(form)} loading={saveMutation.isPending}>
                <Save className="h-4 w-4" /> Save company profile
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        <TabsContent value="subscription">
          <Card>
            <CardHeader>
              <CardTitle>Subscription defaults</CardTitle>
              <CardDescription>Global defaults for new restaurant onboarding and renewals.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Default trial days">
                  <Input
                    type="number"
                    min={0}
                    value={form.subscription_defaults.trial_days}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        subscription_defaults: {
                          ...form.subscription_defaults,
                          trial_days: Number(e.target.value) || 0,
                        },
                      })
                    }
                  />
                </FormField>
                <FormField label="Grace period days">
                  <Input
                    type="number"
                    min={0}
                    value={form.subscription_defaults.grace_period_days}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        subscription_defaults: {
                          ...form.subscription_defaults,
                          grace_period_days: Number(e.target.value) || 0,
                        },
                      })
                    }
                  />
                </FormField>
                <FormField label="Default billing cycle">
                  <Select
                    value={form.subscription_defaults.billing_cycle}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        subscription_defaults: {
                          ...form.subscription_defaults,
                          billing_cycle: e.target.value as 'monthly' | 'annual',
                        },
                      })
                    }
                  >
                    <option value="monthly">Monthly</option>
                    <option value="annual">Annual</option>
                  </Select>
                </FormField>
                <FormField label="Default currency">
                  <Input
                    value={form.subscription_defaults.currency}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        subscription_defaults: { ...form.subscription_defaults, currency: e.target.value },
                      })
                    }
                  />
                </FormField>
              </div>
              <div className="space-y-3 rounded-lg border border-line bg-[#FAFBF8] p-4">
                <Switch
                  checked={form.subscription_defaults.auto_renew}
                  onChange={(checked) =>
                    setForm({
                      ...form,
                      subscription_defaults: { ...form.subscription_defaults, auto_renew: checked },
                    })
                  }
                  label="Auto-renew subscriptions"
                />
                <Switch
                  checked={form.subscription_defaults.prorate_upgrades}
                  onChange={(checked) =>
                    setForm({
                      ...form,
                      subscription_defaults: { ...form.subscription_defaults, prorate_upgrades: checked },
                    })
                  }
                  label="Prorate plan upgrades"
                />
              </div>
            </CardContent>
            <CardFooter className="justify-end">
              <Button onClick={() => saveMutation.mutate(form)} loading={saveMutation.isPending}>
                <Save className="h-4 w-4" /> Save subscription defaults
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card>
            <CardHeader>
              <CardTitle>Billing & payment gateway settings</CardTitle>
              <CardDescription>Configure invoice numbering, tax, and enabled collection channels.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Invoice prefix">
                  <Input
                    value={form.payments.invoice_prefix}
                    onChange={(e) => setForm({ ...form, payments: { ...form.payments, invoice_prefix: e.target.value } })}
                  />
                </FormField>
                <FormField label="Default tax %">
                  <Input
                    type="number"
                    step="0.01"
                    value={form.payments.tax_percent}
                    onChange={(e) =>
                      setForm({ ...form, payments: { ...form.payments, tax_percent: Number(e.target.value) || 0 } })
                    }
                  />
                </FormField>
                <FormField label="Payment terms (days)">
                  <Input
                    type="number"
                    value={form.payments.payment_terms_days}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        payments: { ...form.payments, payment_terms_days: Number(e.target.value) || 0 },
                      })
                    }
                  />
                </FormField>
                <FormField label="Accepted methods">
                  <Input
                    value={form.payments.accepted_methods}
                    onChange={(e) =>
                      setForm({ ...form, payments: { ...form.payments, accepted_methods: e.target.value } })
                    }
                  />
                </FormField>
              </div>
              <div className="rounded-lg border border-line bg-[#FAFBF8] p-4">
                <Switch
                  checked={form.payments.auto_generate_invoices}
                  onChange={(checked) =>
                    setForm({ ...form, payments: { ...form.payments, auto_generate_invoices: checked } })
                  }
                  label="Automatically issue subscription invoices"
                />
              </div>
            </CardContent>
            <CardFooter className="justify-end">
              <Button onClick={() => saveMutation.mutate(form)} loading={saveMutation.isPending}>
                <Save className="h-4 w-4" /> Save billing settings
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        <TabsContent value="email">
          <Card>
            <CardHeader>
              <CardTitle>Email & SMTP configuration</CardTitle>
              <CardDescription>Outgoing sender identity used for notifications and password resets.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <FormField label="From name">
                <Input
                  value={form.email.from_name}
                  onChange={(e) => setForm({ ...form, email: { ...form.email, from_name: e.target.value } })}
                />
              </FormField>
              <FormField label="From email">
                <Input
                  type="email"
                  value={form.email.from_email}
                  onChange={(e) => setForm({ ...form, email: { ...form.email, from_email: e.target.value } })}
                />
              </FormField>
              <FormField label="SMTP host">
                <Input
                  value={form.email.smtp_host ?? ''}
                  onChange={(e) => setForm({ ...form, email: { ...form.email, smtp_host: e.target.value } })}
                />
              </FormField>
              <FormField label="SMTP port">
                <Input
                  type="number"
                  value={form.email.smtp_port}
                  onChange={(e) =>
                    setForm({ ...form, email: { ...form.email, smtp_port: Number(e.target.value) || 587 } })
                  }
                />
              </FormField>
            </CardContent>
            <CardFooter className="justify-end">
              <Button onClick={() => saveMutation.mutate(form)} loading={saveMutation.isPending}>
                <Save className="h-4 w-4" /> Save email settings
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card>
            <CardHeader>
              <CardTitle>Platform notification rules</CardTitle>
              <CardDescription>Choose which operational alerts are dispatched to platform administrators.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(
                [
                  ['new_restaurant', 'New restaurant registrations'],
                  ['subscription_renewal', 'Upcoming subscription renewals'],
                  ['payment_received', 'Verified subscription payments'],
                  ['payment_failed', 'Failed payment attempts'],
                  ['ticket_created', 'New support tickets'],
                  ['weekly_digest', 'Weekly executive summary'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="rounded-lg border border-line bg-[#FAFBF8] p-4">
                  <Switch
                    checked={form.notifications[key]}
                    onChange={(checked) =>
                      setForm({
                        ...form,
                        notifications: { ...form.notifications, [key]: checked },
                      })
                    }
                    label={label}
                  />
                </div>
              ))}
            </CardContent>
            <CardFooter className="justify-end">
              <Button onClick={() => saveMutation.mutate(form)} loading={saveMutation.isPending}>
                <Save className="h-4 w-4" /> Save notification preferences
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
