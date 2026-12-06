import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Eye, EyeOff, Save, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, FormField, Input, Select, Switch } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { getData, postData, putData } from '@/lib/api/client'

interface EsewaConfiguration {
  environment: 'sandbox' | 'production'
  product_code: string
  intent_product_code: string
  enabled: boolean
  epay_enabled: boolean
  intent_enabled: boolean
  epay_secret_configured: boolean
  intent_access_key_configured: boolean
  verification_status: string
  verified_at: string | null
  last_connection_test_at: string | null
}

interface EsewaRevealedCredentials {
  epay_secret_key: string | null
  intent_access_key: string | null
}

interface EsewaConfigurationForm extends EsewaConfiguration {
  epay_secret_key: string
  intent_access_key: string
}

const blankConfiguration: EsewaConfigurationForm = {
  environment: 'sandbox',
  product_code: 'EPAYTEST',
  intent_product_code: 'EPAYTEST',
  enabled: false,
  epay_enabled: true,
  intent_enabled: false,
  epay_secret_configured: false,
  intent_access_key_configured: false,
  verification_status: 'unverified',
  verified_at: null,
  last_connection_test_at: null,
  epay_secret_key: '',
  intent_access_key: '',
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
  const [editingEpaySecret, setEditingEpaySecret] = useState(false)
  const [editingIntentKey, setEditingIntentKey] = useState(false)
  const [secretsRevealed, setSecretsRevealed] = useState(false)
  const [epaySecretChanged, setEpaySecretChanged] = useState(false)
  const [intentKeyChanged, setIntentKeyChanged] = useState(false)
  const [revealPending, setRevealPending] = useState(false)

  useEffect(() => {
    if (query.data) {
      setForm({ ...blankConfiguration, ...query.data, epay_secret_key: '', intent_access_key: '' })
      setEditingEpaySecret(false)
      setEditingIntentKey(false)
      setSecretsRevealed(false)
      setEpaySecretChanged(false)
      setIntentKeyChanged(false)
    }
  }, [query.data])

  const save = useMutation({
    mutationFn: () =>
      putData<EsewaConfiguration>(endpoint, {
        environment: form.environment,
        product_code: form.product_code,
        intent_product_code: form.intent_product_code,
        enabled: form.enabled,
        epay_enabled: form.epay_enabled,
        intent_enabled: form.intent_enabled,
        ...(epaySecretChanged && form.epay_secret_key ? { epay_secret_key: form.epay_secret_key } : {}),
        ...(intentKeyChanged && form.intent_access_key ? { intent_access_key: form.intent_access_key } : {}),
      }),
    onSuccess: async (configuration) => {
      queryClient.setQueryData(key, configuration)
      setForm((current) => ({ ...current, ...configuration, epay_secret_key: '', intent_access_key: '' }))
      setEditingEpaySecret(false)
      setEditingIntentKey(false)
      setSecretsRevealed(false)
      setEpaySecretChanged(false)
      setIntentKeyChanged(false)
      await queryClient.invalidateQueries({ queryKey: key })
      toast.success('eSewa settings saved')
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const test = useMutation({
    mutationFn: (flow: 'epay' | 'intent') =>
      postData<{ configuration: EsewaConfiguration }>(`${endpoint}/test`, { flow }),
    onSuccess: async (result) => {
      queryClient.setQueryData(key, result.configuration)
      toast.success('eSewa endpoint is reachable; merchant credentials are not yet verified by a completed payment')
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const revealCredentials = async () => {
    setRevealPending(true)
    try {
      const credentials = await postData<EsewaRevealedCredentials>(`${endpoint}/reveal`)
      setForm((current) => ({
        ...current,
        epay_secret_key: credentials.epay_secret_key ?? '',
        intent_access_key: credentials.intent_access_key ?? '',
      }))
      setSecretsRevealed(true)
      setEditingEpaySecret(true)
      setEditingIntentKey(true)
      setEpaySecretChanged(false)
      setIntentKeyChanged(false)
    } catch (error) {
      toast.error(normalizeApiError(error).message)
    } finally {
      setRevealPending(false)
    }
  }

  const hideCredentials = () => {
    setSecretsRevealed(false)
    setEditingEpaySecret(false)
    setEditingIntentKey(false)
    setForm((current) => ({
      ...current,
      epay_secret_key: epaySecretChanged ? current.epay_secret_key : '',
      intent_access_key: intentKeyChanged ? current.intent_access_key : '',
    }))
  }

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
          Credentials are encrypted at rest and never returned. Connection checks confirm endpoint reachability; only a verified payment confirms merchant credentials.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Environment">
            <Select
              value={form.environment}
              disabled={!editable}
              onChange={(event) => setForm({ ...form, environment: event.target.value as EsewaConfigurationForm['environment'] })}
            >
              <option value="sandbox">Sandbox</option>
              <option value="production">Production</option>
            </Select>
          </FormField>
          <FormField label="Merchant product code" required>
            <Input autoComplete="off" value={form.product_code} disabled={!editable} onChange={(event) => setForm({ ...form, product_code: event.target.value })} />
          </FormField>
          <FormField label="Intent product code" hint="If eSewa issued a separate code for Intent, enter it here; otherwise the ePay code is used.">
            <Input autoComplete="off" value={form.intent_product_code} disabled={!editable} onChange={(event) => setForm({ ...form, intent_product_code: event.target.value })} />
          </FormField>
          <FormField label="ePay v2 secret key" hint={form.epay_secret_configured ? 'Saved credential is masked. Click to replace it; leave blank to keep it unchanged.' : undefined}>
            <Input
              type={secretsRevealed ? 'text' : 'password'}
              autoComplete="new-password"
              value={secretsRevealed
                ? form.epay_secret_key
                : form.epay_secret_key || (form.epay_secret_configured && !editingEpaySecret ? '********' : '')}
              disabled={!editable}
              readOnly={form.epay_secret_configured && !editingEpaySecret}
              onClick={() => {
                if (form.epay_secret_configured && !editingEpaySecret) setEditingEpaySecret(true)
              }}
              onChange={(event) => {
                setEpaySecretChanged(true)
                setForm({ ...form, epay_secret_key: event.target.value })
              }}
            />
          </FormField>
          <FormField label="Intent access key" hint={form.intent_access_key_configured ? 'Saved key is masked. Click to replace it; leave blank to keep it unchanged.' : undefined}>
            <Input
              type={secretsRevealed ? 'text' : 'password'}
              autoComplete="new-password"
              value={secretsRevealed
                ? form.intent_access_key
                : form.intent_access_key || (form.intent_access_key_configured && !editingIntentKey ? '********' : '')}
              disabled={!editable}
              readOnly={form.intent_access_key_configured && !editingIntentKey}
              onClick={() => {
                if (form.intent_access_key_configured && !editingIntentKey) setEditingIntentKey(true)
              }}
              onChange={(event) => {
                setIntentKeyChanged(true)
                setForm({ ...form, intent_access_key: event.target.value })
              }}
            />
          </FormField>
        </div>
        <div className="space-y-3 rounded-lg border border-line bg-[#FAFBF8] p-4">
          <Switch checked={form.enabled} onChange={(enabled) => setForm({ ...form, enabled })} disabled={!editable} label="Enable eSewa payments" />
          <Switch checked={form.epay_enabled} onChange={(epay_enabled) => setForm({ ...form, epay_enabled })} disabled={!editable} label="Enable ePay v2 web checkout" />
          <Switch checked={form.intent_enabled} onChange={(intent_enabled) => setForm({ ...form, intent_enabled })} disabled={!editable} label="Enable Intent checkout" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted">
            <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" /> Status: {form.verification_status}</span>
            {form.last_connection_test_at ? <span className="ml-3">Last endpoint test: {new Date(form.last_connection_test_at).toLocaleString()}</span> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {secretsRevealed ? (
              <Button type="button" variant="outline" onClick={hideCredentials}><EyeOff className="h-4 w-4" /> Hide credentials</Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                disabled={!editable || revealPending || Boolean(form.epay_secret_key || form.intent_access_key)}
                loading={revealPending}
                onClick={revealCredentials}
              >
                <Eye className="h-4 w-4" /> Show saved credentials
              </Button>
            )}
            <Button type="button" variant="outline" disabled={!editable || !form.epay_enabled} loading={test.isPending} onClick={() => test.mutate('epay')}>Test ePay endpoint</Button>
            <Button type="button" variant="outline" disabled={!editable || !form.intent_enabled} loading={test.isPending} onClick={() => test.mutate('intent')}>Test Intent endpoint</Button>
            {editable ? <Button type="submit" loading={save.isPending}><Save className="h-4 w-4" /> Save gateway</Button> : null}
          </div>
        </div>
      </CardContent>
      </form>
    </Card>
  )
}
