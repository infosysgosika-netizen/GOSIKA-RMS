import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, Building2, CreditCard, Mail, Save, ShieldCheck, Trash2 } from 'lucide-react'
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
import { EsewaGatewaySettings } from '@/components/payments/EsewaGatewaySettings'
import { platformApi } from '../api'
import type { PlatformSettings } from '../types'

const DEFAULT_LOGO_URL = '/images/gosika-logo.png'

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
    email_reminder_days: [7, 3, 1],
  },
  email: {
    from_name: 'GOSIKA RMS',
    from_email: '',
    reply_to: '',
    smtp_host: '',
    smtp_port: 587,
    smtp_username: '',
    smtp_password: '',
    smtp_password_configured: false,
    smtp_password_source: null,
    clear_smtp_password: false,
    encryption: 'tls',
  },
  email_templates: {
    owner_setup: {
      label: 'Restaurant owner account setup',
      subject: 'Set up your {{restaurant_name}} account',
      heading: 'Welcome to {{restaurant_name}}',
      body: 'Hello {{owner_name}},\n\nYour restaurant workspace is ready. Set a password and verify your email to activate your owner account.\n\nThis secure link expires in 60 minutes.',
      action_label: 'Set password and verify email',
    },
    password_reset: {
      label: 'Password reset',
      subject: 'Reset your GOSIKA RMS password',
      heading: 'Reset your password',
      body: 'Hello {{user_name}},\n\nWe received a request to reset your GOSIKA RMS password.\n\nIf you did not request this, you can ignore this email. This link expires in 60 minutes.',
      action_label: 'Reset password',
    },
    subscription_expiring: {
      label: 'Subscription expiring',
      subject: '{{restaurant_name}} subscription expires soon',
      heading: 'Subscription ending soon',
      body: 'Hello {{owner_name}},\n\nYour {{plan_name}} subscription for {{restaurant_name}} expires on {{ends_at}} (in {{days_remaining}} days). Renew before then to avoid interruption.',
      action_label: 'View subscription',
    },
    subscription_expired: {
      label: 'Subscription expired',
      subject: '{{restaurant_name}} subscription has expired',
      heading: 'Subscription expired',
      body: 'Hello {{owner_name}},\n\nThe {{plan_name}} subscription for {{restaurant_name}} expired on {{ends_at}}. Contact GOSIKA support or renew your subscription to continue service.',
      action_label: 'View subscription',
    },
    order_receipt: {
      label: 'Completed order receipt',
      subject: 'Receipt for order {{order_number}} at {{restaurant_name}}',
      heading: 'Thank you for your order',
      body: 'Hello {{customer_name}},\n\nYour order {{order_number}} at {{restaurant_name}} is complete. Your receipt is below.',
      action_label: 'View order',
    },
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
  const [reminderDaysInput, setReminderDaysInput] = useState(
    DEFAULT_SETTINGS.subscription_defaults.email_reminder_days.join(', '),
  )
  const [testRecipient, setTestRecipient] = useState('')

  useEffect(() => {
    if (!query.data) return
    setForm({
      company: { ...DEFAULT_SETTINGS.company, ...(query.data.company ?? {}) },
      subscription_defaults: {
        ...DEFAULT_SETTINGS.subscription_defaults,
        ...(query.data.subscription_defaults ?? {}),
      },
      email: { ...DEFAULT_SETTINGS.email, ...(query.data.email ?? {}) },
      email_templates: {
        ...DEFAULT_SETTINGS.email_templates,
        ...(query.data.email_templates ?? {}),
      },
      payments: { ...DEFAULT_SETTINGS.payments, ...(query.data.payments ?? {}) },
      notifications: { ...DEFAULT_SETTINGS.notifications, ...(query.data.notifications ?? {}) },
    })
    setReminderDaysInput(
      (query.data.subscription_defaults?.email_reminder_days ?? DEFAULT_SETTINGS.subscription_defaults.email_reminder_days).join(', '),
    )
  }, [query.data])

  const saveMutation = useMutation({
    mutationFn: (payload: PlatformSettings) => platformApi.updateSettings(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(['platform', 'settings'], updated)
      toast.success('Platform settings saved')
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const testEmailMutation = useMutation({
    mutationFn: async () => {
      await platformApi.updateSettings({ email: form.email })
      return platformApi.sendTestEmail(testRecipient)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['platform', 'settings'] })
      toast.success(`Test email sent to ${testRecipient}`)
    },
    onError: async (error) => {
      await queryClient.invalidateQueries({ queryKey: ['platform', 'settings'] })
      toast.error(normalizeApiError(error).message)
    },
  })

  const logoMutation = useMutation({
    mutationFn: platformApi.uploadLogo,
    onSuccess: (branding) => {
      queryClient.setQueryData(['public', 'branding'], branding)
      queryClient.setQueryData<PlatformSettings>(['platform', 'settings'], (current) =>
        current ? { ...current, company: { ...current.company, logo_url: branding.logo_url } } : current,
      )
      setForm((current) => ({ ...current, company: { ...current.company, logo_url: branding.logo_url } }))
      toast.success('Company logo updated')
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const removeLogoMutation = useMutation({
    mutationFn: platformApi.deleteLogo,
    onSuccess: (branding) => {
      queryClient.setQueryData(['public', 'branding'], branding)
      queryClient.setQueryData<PlatformSettings>(['platform', 'settings'], (current) =>
        current ? { ...current, company: { ...current.company, logo_url: null } } : current,
      )
      setForm((current) => ({ ...current, company: { ...current.company, logo_url: null } }))
      toast.success('Company logo reset to the default')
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
          <TabsTrigger value="email-templates">
            <Mail className="h-4 w-4" /> Email templates
          </TabsTrigger>
          <TabsTrigger value="notifications">
            <Bell className="h-4 w-4" /> Notifications
          </TabsTrigger>
        </TabsList>

        <TabsContent value="company">
          <Card>
            <CardHeader>
              <CardTitle>Company profile</CardTitle>
              <CardDescription>Displayed across the platform, on subscription invoices, and in platform communications.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-4 rounded-xl border border-line bg-[#FAFBF8] p-4 sm:col-span-2 sm:flex-row sm:items-center">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-line bg-surface p-2">
                  <img
                    src={form.company.logo_url || DEFAULT_LOGO_URL}
                    alt="Company logo preview"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <FormField label="Company logo" hint="Upload a PNG, JPEG, or WebP image up to 2 MB. This logo appears throughout the app.">
                    <Input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={logoMutation.isPending || removeLogoMutation.isPending}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0]
                        if (file) logoMutation.mutate(file)
                        event.currentTarget.value = ''
                      }}
                    />
                  </FormField>
                </div>
                {form.company.logo_url ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => removeLogoMutation.mutate()}
                    loading={removeLogoMutation.isPending}
                    disabled={logoMutation.isPending}
                  >
                    <Trash2 className="h-4 w-4" /> Reset logo
                  </Button>
                ) : null}
              </div>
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
                <FormField
                  label="Subscription email reminders"
                  hint="Days before expiry, comma-separated. Use an empty value to disable pre-expiry reminders; the expiry notice remains enabled."
                >
                  <Input
                    value={reminderDaysInput}
                    onChange={(e) => {
                      setReminderDaysInput(e.target.value)
                      const days = e.target.value
                        .split(',')
                        .map((value) => value.trim())
                        .filter((value) => /^\d+$/.test(value))
                        .map(Number)
                        .filter((value) => value > 0 && value <= 90)
                      setForm({
                        ...form,
                        subscription_defaults: {
                          ...form.subscription_defaults,
                          email_reminder_days: [...new Set(days)].sort((a, b) => b - a),
                        },
                      })
                    }}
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
          <div className="space-y-4">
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
          <EsewaGatewaySettings endpoint="/platform/payment-gateways/esewa" />
          </div>
        </TabsContent>

        <TabsContent value="email">
          <Card>
            <CardHeader>
              <CardTitle>Email & SMTP configuration</CardTitle>
              <CardDescription>
                Existing server MAIL_* settings prefill fields unless Platform Settings already has a value. Sending a test saves these settings first. Passwords are never returned by the API.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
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
                <FormField label="Reply-to email">
                  <Input
                    type="email"
                    value={form.email.reply_to}
                    onChange={(e) => setForm({ ...form, email: { ...form.email, reply_to: e.target.value } })}
                  />
                </FormField>
                <FormField label="SMTP host">
                  <Input
                    placeholder="smtp.gmail.com"
                    value={form.email.smtp_host}
                    onChange={(e) => setForm({ ...form, email: { ...form.email, smtp_host: e.target.value } })}
                  />
                </FormField>
                <FormField label="SMTP port">
                  <Input
                    type="number"
                    min={1}
                    max={65535}
                    value={form.email.smtp_port}
                    onChange={(e) => setForm({ ...form, email: { ...form.email, smtp_port: Number(e.target.value) || 587 } })}
                  />
                </FormField>
                <FormField label="Encryption">
                  <Select
                    value={form.email.encryption}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        email: { ...form.email, encryption: e.target.value as 'tls' | 'ssl' | 'none' },
                      })
                    }
                  >
                    <option value="tls">TLS / STARTTLS</option>
                    <option value="ssl">SSL</option>
                    <option value="none">None</option>
                  </Select>
                </FormField>
                <FormField label="SMTP username">
                  <Input
                    autoComplete="off"
                    value={form.email.smtp_username}
                    onChange={(e) => setForm({ ...form, email: { ...form.email, smtp_username: e.target.value } })}
                  />
                </FormField>
                <FormField
                  label="SMTP password / app password"
                  hint={
                    form.email.smtp_password_source === 'environment'
                      ? 'A server environment password is configured but never displayed. Leave blank to keep using it, or enter a password to save an encrypted platform override.'
                      : form.email.smtp_password_source === 'platform'
                        ? 'A password is saved securely. Leave blank to keep it unchanged.'
                        : undefined
                  }
                >
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={form.email.smtp_password}
                    placeholder={form.email.smtp_password_configured ? 'Configured securely' : ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        email: {
                          ...form.email,
                          smtp_password: e.target.value,
                          clear_smtp_password: false,
                        },
                      })
                    }
                  />
                </FormField>
                {form.email.smtp_password_source === 'platform' ? (
                  <div className="flex items-center rounded-lg border border-line bg-[#FAFBF8] p-3">
                    <Switch
                      checked={form.email.clear_smtp_password}
                      onChange={(checked) =>
                        setForm({ ...form, email: { ...form.email, clear_smtp_password: checked, smtp_password: '' } })
                      }
                      label="Clear platform password (use server environment password if configured)"
                    />
                  </div>
                ) : null}
              </div>
              <div className="flex flex-col gap-3 rounded-lg border border-line bg-[#FAFBF8] p-4 sm:flex-row sm:items-end">
                <FormField label="Send test email to">
                  <Input
                    type="email"
                    value={testRecipient}
                    placeholder="you@example.com"
                    onChange={(e) => setTestRecipient(e.target.value)}
                  />
                </FormField>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!testRecipient}
                  loading={testEmailMutation.isPending}
                  onClick={() => testEmailMutation.mutate()}
                >
                  <Mail className="h-4 w-4" /> Send test email
                </Button>
              </div>
              <p className="text-xs leading-relaxed text-muted">
                Gmail users: enable 2-Step Verification and use a Google App Password as the SMTP password (paste the 16-character value without spaces). Do not use your regular Gmail password.
              </p>
            </CardContent>
            <CardFooter className="justify-end">
              <Button onClick={() => saveMutation.mutate(form)} loading={saveMutation.isPending}>
                <Save className="h-4 w-4" /> Save email settings
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        <TabsContent value="email-templates">
          <Card>
            <CardHeader>
              <CardTitle>Transactional email templates</CardTitle>
              <CardDescription>
                Edit the subject and copy for account setup, password reset, subscription expiry, and order receipts.
                The platform logo and layout are applied automatically. Use tokens such as {'{{restaurant_name}}'} in your copy.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {(Object.keys(form.email_templates) as Array<keyof PlatformSettings['email_templates']>).map((key) => {
                const template = form.email_templates[key]
                return (
                  <section key={key} className="space-y-3 rounded-xl border border-line p-4">
                    <h3 className="font-semibold text-ink">{template.label}</h3>
                    <FormField label="Subject">
                      <Input
                        value={template.subject}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            email_templates: {
                              ...form.email_templates,
                              [key]: { ...template, subject: e.target.value },
                            },
                          })
                        }
                      />
                    </FormField>
                    <FormField label="Heading">
                      <Input
                        value={template.heading}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            email_templates: {
                              ...form.email_templates,
                              [key]: { ...template, heading: e.target.value },
                            },
                          })
                        }
                      />
                    </FormField>
                    <FormField label="Body">
                      <textarea
                        rows={5}
                        className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-forest"
                        value={template.body}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            email_templates: {
                              ...form.email_templates,
                              [key]: { ...template, body: e.target.value },
                            },
                          })
                        }
                      />
                    </FormField>
                    <FormField label="Button label">
                      <Input
                        value={template.action_label}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            email_templates: {
                              ...form.email_templates,
                              [key]: { ...template, action_label: e.target.value },
                            },
                          })
                        }
                      />
                    </FormField>
                  </section>
                )
              })}
            </CardContent>
            <CardFooter className="justify-end">
              <Button onClick={() => saveMutation.mutate(form)} loading={saveMutation.isPending}>
                <Save className="h-4 w-4" /> Save email templates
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
