import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Save, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, FormField, Input, Select, Switch } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { getData, postData, putData } from '@/lib/api/client'

interface EsewaConfiguration {
  environment: 'sandbox' | 'production'
  product_code: string
  enabled: boolean
  epay_enabled: boolean
  epay_secret_configured: boolean
  sandbox_epay_secret_configured?: boolean
  production_epay_secret_configured?: boolean
  verification_status: string
  verified_at: string | null
  last_connection_test_at: string | null
}

interface EsewaConfigurationForm extends EsewaConfiguration {
  epay_secret_key: string
}

const blankConfiguration: EsewaConfigurationForm = {
  environment: 'sandbox',
  product_code: 'EPAYTEST',
  enabled: false,
  epay_enabled: true,
  epay_secret_configured: false,
  verification_status: 'unverified',
  verified_at: null,
  last_connection_test_at: null,
  epay_secret_key: '',
}

export function EsewaGatewaySettings({
  endpoint,
  editable = true,
}: {
  endpoint: string
  editable?: boolean
}) {
  const queryClient = useQueryClient()
  const key = ['esewa-configuration', endpoint]
  const query = useQuery({
    queryKey: key,
    queryFn: () => getData<EsewaConfiguration>(endpoint),
  })
  const [form, setForm] = useState<EsewaConfigurationForm>(blankConfiguration)

  useEffect(() => {
    if (query.data) {
      setForm({ ...blankConfiguration, ...query.data, epay_secret_key: '' })
    }
  }, [query.data])

  const save = useMutation({
    mutationFn: () =>
      putData<EsewaConfiguration>(endpoint, {
        environment: form.environment,
        product_code: form.product_code,
        enabled: form.enabled,
        epay_enabled: form.epay_enabled,
        ...(form.epay_secret_key.trim() ? { epay_secret_key: form.epay_secret_key.trim() } : {}),
      }),
    onSuccess: async (configuration) => {
      queryClient.setQueryData(key, configuration)
      setForm((current) => ({ ...current, ...configuration, epay_secret_key: '' }))
      await queryClient.invalidateQueries({ queryKey: key })
      toast.success('eSewa settings saved')
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const test = useMutation({
    mutationFn: () =>
      postData<{ configuration: EsewaConfiguration; message: string }>(`${endpoint}/test`),
    onSuccess: async (result) => {
      queryClient.setQueryData(key, result.configuration)
      toast.success(result.message)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  if (query.isError) {
    return (
      <Card>
        <CardContent className="p-5 text-sm text-danger">
          Could not load eSewa settings: {normalizeApiError(query.error).message}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <form onSubmit={(event) => { event.preventDefault(); save.mutate() }} noValidate>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5" /> eSewa gateway</CardTitle>
        <CardDescription>
          ePay V2 web checkout for desktop and mobile browsers. Saved credentials are encrypted and never returned; endpoint tests do not create a payment.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Environment">
            <Select
              value={form.environment}
              disabled={!editable}
              onChange={(event) => {
                const environment = event.target.value as EsewaConfigurationForm['environment']
                setForm((current) => ({
                  ...current,
                  environment,
                  epay_secret_configured: environment === 'sandbox'
                    ? Boolean(current.sandbox_epay_secret_configured)
                    : Boolean(current.production_epay_secret_configured),
                  epay_secret_key: '',
                }))
              }}
            >
              <option value="sandbox">Sandbox</option>
              <option value="production">Production</option>
            </Select>
          </FormField>
          <FormField label="Merchant product code" required>
            <Input autoComplete="off" value={form.product_code} disabled={!editable} onChange={(event) => setForm({ ...form, product_code: event.target.value })} />
          </FormField>
          <FormField label="ePay V2 secret key" hint={form.epay_secret_configured ? `A ${form.environment} secret is saved and masked. Enter a new value only to replace it.` : `Enter the ePay secret issued for ${form.environment}.`}>
            <Input
              type="password"
              autoComplete="new-password"
              value={form.epay_secret_key}
              placeholder={form.epay_secret_configured ? 'Saved credential (masked)' : 'Enter ePay secret key'}
              disabled={!editable}
              onChange={(event) => setForm({ ...form, epay_secret_key: event.target.value })}
            />
          </FormField>
        </div>
        <div className="space-y-3 rounded-lg border border-line bg-[#FAFBF8] p-4">
          <Switch checked={form.enabled} onChange={(enabled) => setForm({ ...form, enabled })} disabled={!editable} label="Enable eSewa payments" />
          <Switch checked={form.epay_enabled} onChange={(epay_enabled) => setForm({ ...form, epay_enabled })} disabled={!editable} label="Enable ePay v2 web checkout" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted">
            <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" /> Status: {form.verification_status}</span>
            {form.last_connection_test_at ? <span className="ml-3">Last endpoint test: {new Date(form.last_connection_test_at).toLocaleString()}</span> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={!editable} loading={test.isPending} onClick={() => test.mutate()}>Test ePay endpoint</Button>
            {editable ? <Button type="submit" loading={save.isPending}><Save className="h-4 w-4" /> Save gateway</Button> : null}
          </div>
        </div>
      </CardContent>
      </form>
    </Card>
  )
}
