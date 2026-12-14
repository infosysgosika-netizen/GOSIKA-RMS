import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, ErrorState, FormField, Input, PageHeader, Select, Skeleton, Switch, Textarea } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { platformApi } from '../api'
import type { PlatformSettings } from '../types'

export default function PlatformBillingSettingsPage() {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['platform', 'settings'],
    queryFn: platformApi.getSettings,
  })
  const [form, setForm] = useState<PlatformSettings | null>(null)
  const [reminderInput, setReminderInput] = useState('7, 3, 1')

  useEffect(() => {
    if (query.data) {
      setForm(query.data)
      setReminderInput((query.data.subscription_defaults?.email_reminder_days ?? [7, 3, 1]).join(', '))
    }
  }, [query.data])

  const save = useMutation({
    mutationFn: () =>
      platformApi.updateSettings({
        company: form!.company,
        payments: form!.payments,
        subscription_defaults: form!.subscription_defaults,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['platform', 'settings'], updated)
      toast.success('Billing settings saved')
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  if (query.isLoading || !form) {
    return (
      <div className="page-container space-y-6">
        <PageHeader eyebrow="Platform Settings" title="Billing settings" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="page-container space-y-6">
        <PageHeader eyebrow="Platform Settings" title="Billing settings" />
        <ErrorState title="Could not load settings" description={normalizeApiError(query.error).message} onRetry={() => query.refetch()} />
      </div>
    )
  }

  return (
    <div className="page-container space-y-6">
      <Link to="/platform/settings" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to platform settings
      </Link>
      <PageHeader
        eyebrow="Platform Settings"
        title="Billing & invoice settings"
        description="Configure legal entity details, invoice numbering, tax rules, reminders, grace periods, and upgrade/downgrade defaults."
        actions={
          <Button onClick={() => save.mutate()} loading={save.isPending}>
            <Save className="h-4 w-4" /> Save billing settings
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Issuing entity & invoice formatting</CardTitle>
          <CardDescription>Displayed on generated subscription invoices and PDF receipts.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField label="Legal entity name">
            <Input value={form.company.legal_name ?? ''} onChange={(e) => setForm({ ...form, company: { ...form.company, legal_name: e.target.value } })} />
          </FormField>
          <FormField label="Billing email">
            <Input type="email" value={form.company.email} onChange={(e) => setForm({ ...form, company: { ...form.company, email: e.target.value } })} />
          </FormField>
          <FormField label="Invoice prefix">
            <Input value={form.payments.invoice_prefix} onChange={(e) => setForm({ ...form, payments: { ...form.payments, invoice_prefix: e.target.value } })} />
          </FormField>
          <FormField label="Invoice number format">
            <Input value={form.payments.invoice_number_format ?? '{PREFIX}-{YYYY}-{NNNNNN}'} onChange={(e) => setForm({ ...form, payments: { ...form.payments, invoice_number_format: e.target.value } })} />
          </FormField>
          <FormField label="Default tax %">
            <Input type="number" step="0.01" value={form.payments.tax_percent} onChange={(e) => setForm({ ...form, payments: { ...form.payments, tax_percent: Number(e.target.value) || 0 } })} />
          </FormField>
          <FormField label="Tax registration / PAN">
            <Input value={form.payments.tax_registration_number ?? ''} onChange={(e) => setForm({ ...form, payments: { ...form.payments, tax_registration_number: e.target.value } })} />
          </FormField>
          <FormField label="Invoice due period (days)">
            <Input type="number" value={form.payments.payment_terms_days} onChange={(e) => setForm({ ...form, payments: { ...form.payments, payment_terms_days: Number(e.target.value) || 0 } })} />
          </FormField>
          <FormField label="Default currency">
            <Input value={form.payments.currency} onChange={(e) => setForm({ ...form, payments: { ...form.payments, currency: e.target.value } })} />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Default invoice terms">
              <Textarea value={form.payments.invoice_terms ?? ''} onChange={(e) => setForm({ ...form, payments: { ...form.payments, invoice_terms: e.target.value } })} />
            </FormField>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Subscription lifecycle & grace policy</CardTitle>
          <CardDescription>Control renewal reminders, grace-period behavior, and plan-change policies.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Grace period (days)">
              <Input type="number" min={0} value={form.subscription_defaults.grace_period_days} onChange={(e) => setForm({ ...form, subscription_defaults: { ...form.subscription_defaults, grace_period_days: Number(e.target.value) || 0 } })} />
            </FormField>
            <FormField label="Renewal reminder days (comma-separated)">
              <Input
                value={reminderInput}
                onChange={(e) => {
                  setReminderInput(e.target.value)
                  const days = e.target.value.split(',').map((v) => Number(v.trim())).filter((v) => Number.isInteger(v) && v > 0 && v <= 90)
                  setForm({ ...form, subscription_defaults: { ...form.subscription_defaults, email_reminder_days: [...new Set(days)].sort((a, b) => b - a) } })
                }}
              />
            </FormField>
            <FormField label="Expiry access policy">
              <Select
                value={form.subscription_defaults.expiry_access_policy ?? 'grace_full'}
                onChange={(e) => setForm({ ...form, subscription_defaults: { ...form.subscription_defaults, expiry_access_policy: e.target.value as 'restrict_all' | 'read_only' | 'grace_full' } })}
              >
                <option value="grace_full">Allow full access during grace period</option>
                <option value="read_only">Read-only during grace period</option>
                <option value="restrict_all">Restrict immediately on expiry</option>
              </Select>
            </FormField>
            <FormField label="Default downgrade policy">
              <Select
                value={form.subscription_defaults.default_downgrade_policy ?? 'end_of_period'}
                onChange={(e) => setForm({ ...form, subscription_defaults: { ...form.subscription_defaults, default_downgrade_policy: e.target.value as 'end_of_period' | 'immediate' } })}
              >
                <option value="end_of_period">Schedule at next renewal</option>
                <option value="immediate">Immediate (audited)</option>
              </Select>
            </FormField>
          </div>
          <div className="space-y-3 rounded-lg border border-line bg-[#FAFBF8] p-4">
            <Switch
              checked={form.subscription_defaults.prorate_upgrades}
              onChange={(checked) => setForm({ ...form, subscription_defaults: { ...form.subscription_defaults, prorate_upgrades: checked } })}
              label="Prorate mid-cycle plan upgrades"
            />
            <Switch
              checked={form.subscription_defaults.auto_renew}
              onChange={(checked) => setForm({ ...form, subscription_defaults: { ...form.subscription_defaults, auto_renew: checked } })}
              label="Auto-generate renewal invoices"
            />
          </div>
        </CardContent>
        <CardFooter className="justify-end">
          <Button onClick={() => save.mutate()} loading={save.isPending}>
            <Save className="h-4 w-4" /> Save billing settings
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
