import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Check, Building2, Layers3, ArrowRight, ArrowLeft, CreditCard, Lock } from 'lucide-react'
import { PageHeader, Card, CardContent, Button, Input, FormField, Badge } from '@/components/ui'
import { businessApi } from '@/modules/business/api'
import { useAuthStore } from '@/stores/auth-store'
import { toast } from 'sonner'

export default function BusinessOnboardingPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const activePlanName = useAuthStore((s) => s.user?.tenant?.plan?.name)
  const [step, setStep] = useState(1)
  const [selectedCode, setSelectedCode] = useState('general_store')
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null)
  const [legalName, setLegalName] = useState('')
  const [registrationNumber, setRegistrationNumber] = useState('')
  const [panNumber, setPanNumber] = useState('')
  const [vatRegistered, setVatRegistered] = useState(false)
  const [vatNumber, setVatNumber] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const categoriesQuery = useQuery({
    queryKey: ['business', 'categories'],
    queryFn: () => businessApi.categories(),
  })

  const plansQuery = useQuery({
    queryKey: ['business', 'plans', selectedCode],
    queryFn: () => businessApi.plans(selectedCode),
    enabled: Boolean(selectedCode),
  })

  const profileQuery = useQuery({
    queryKey: ['business', 'profile'],
    queryFn: () => businessApi.profile(),
  })

  const modulesQuery = useQuery({
    queryKey: ['business', 'modules'],
    queryFn: () => businessApi.modules(),
  })

  const validateStep2 = (): boolean => {
    const next: Record<string, string> = {}
    if (!legalName.trim()) next.legal_name = 'Legal Business Name is required.'
    if (!registrationNumber.trim()) next.registration_number = 'Registration Number is required.'
    if (!panNumber.trim()) next.pan_number = 'PAN Number is required.'
    if (!phone.trim()) next.phone = 'Phone is required.'
    if (!address.trim()) next.address = 'Address is required.'
    if (!city.trim()) next.city = 'City is required.'
    if (vatRegistered && !vatNumber.trim()) next.vat_number = 'VAT Number is required.'

    setFieldErrors(next)
    if (Object.keys(next).length > 0) {
      toast.error('Please fill in all required registration & tax fields.')
      return false
    }
    return true
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      businessApi.completeOnboarding({
        business_type_code: selectedCode,
        plan_id: selectedPlanId ?? undefined,
        legal_name: legalName.trim(),
        registration_number: registrationNumber.trim(),
        pan_number: panNumber.trim(),
        vat_registered: vatRegistered,
        vat_number: vatRegistered ? vatNumber.trim() : undefined,
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim(),
      }),
    onSuccess: () => {
      toast.success('Business workspace configured with your selected plan!')
      queryClient.invalidateQueries({ queryKey: ['business'] })
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to save business setup.')
    },
  })

  const categories = categoriesQuery.data ?? []
  const plans = plansQuery.data ?? []
  const selectedCategory = categories.find((c) => c.code === selectedCode)
  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0] ?? null
  const enabledModules = (modulesQuery.data ?? []).filter((m) => m.enabled)
  const setupDone = Boolean(profileQuery.data?.onboarding_completed && profileQuery.data?.profile)

  if (setupDone && profileQuery.data?.profile) {
    const profile = profileQuery.data.profile
    const tenant = profileQuery.data.tenant
    return (
      <div className="page-container space-y-6">
        <PageHeader
          eyebrow="Workspace"
          title="Configured Business Setup"
          description="Your business category is permanently configured. You can switch or upgrade subscription plans within your category."
          actions={
            <Button onClick={() => navigate('/app/billing')}>
              <CreditCard className="mr-2 h-4 w-4" />
              Switch Plan
            </Button>
          }
        />

        <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Business category <strong>{profile.business_type?.name ?? 'Business'}</strong> is locked
            after setup and cannot be changed. To change available modules, switch your subscription
            plan.
          </span>
        </div>

        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-semibold text-slate-900 text-base">
                <Building2 className="h-5 w-5 text-blue-600" />
                {profile.legal_name || tenant.name}
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="info">{profile.business_type?.name ?? 'Business'}</Badge>
                <Badge variant="success">{activePlanName ?? 'Active Plan'}</Badge>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">Registration No.</p>
                <p className="font-medium text-slate-900">{profile.registration_number || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">PAN Number</p>
                <p className="font-medium text-slate-900">{profile.pan_number || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">VAT Registered</p>
                <p className="font-medium text-slate-900">
                  {profile.vat_registered ? `Yes (${profile.vat_number || '—'})` : 'No'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Phone</p>
                <p className="font-medium text-slate-900">{tenant.phone || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Address</p>
                <p className="font-medium text-slate-900">{tenant.address || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">City</p>
                <p className="font-medium text-slate-900">{tenant.city || '—'}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Layers3 className="h-4 w-4 text-blue-600" />
                Included Plan Modules ({enabledModules.length})
              </div>
              <Badge variant="neutral">{activePlanName ?? 'Active Plan'}</Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {enabledModules.map((mod) => (
                <div
                  key={mod.module_key}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900">{mod.name}</span>
                    <Badge variant="success" className="text-[10px]">
                      Active
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-600">{mod.description}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  const handleContinue = () => {
    if (step === 2 && !validateStep2()) return
    if (step === 3 && !selectedPlan) {
      toast.error('Please select a plan for your business category.')
      return
    }
    if (step === 3 && !selectedPlanId && selectedPlan) {
      setSelectedPlanId(selectedPlan.id)
    }
    setStep((s) => Math.min(4, s + 1))
  }

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Setup"
        title="Business Setup Wizard"
        description="Step 1: Choose category · Step 2: Business & tax details · Step 3: Select plan · Step 4: Activate modules from your plan."
      />

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {[
          { num: 1, label: 'Business Category' },
          { num: 2, label: 'Registration & Tax' },
          { num: 3, label: 'Select Plan' },
          { num: 4, label: 'Review & Activate' },
        ].map((item) => (
          <div
            key={item.num}
            className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 font-medium ${
              step === item.num
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : step > item.num
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-current/10 text-xs">
              {step > item.num ? <Check className="h-3.5 w-3.5" /> : item.num}
            </span>
            <span>{item.label}</span>
          </div>
        ))}
      </div>

      {step === 1 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => {
            const active = cat.code === selectedCode
            return (
              <Card
                key={cat.id}
                onClick={() => {
                  setSelectedCode(cat.code)
                  setSelectedPlanId(null)
                }}
                className={`cursor-pointer transition-colors ${
                  active ? 'border-blue-600 ring-2 ring-blue-100' : 'hover:border-slate-300'
                }`}
              >
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <Building2 className="h-4 w-4 text-blue-600" />
                      {cat.name}
                    </div>
                    {active && <Badge variant="info">Selected</Badge>}
                  </div>
                  <p className="text-xs text-slate-600">{cat.description}</p>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {step === 2 && (
        <Card>
          <CardContent className="p-6 grid gap-4 md:grid-cols-2">
            <FormField label="Legal Business Name" required error={fieldErrors.legal_name}>
              <Input
                value={legalName}
                onChange={(e) => {
                  setLegalName(e.target.value)
                  if (fieldErrors.legal_name) setFieldErrors((p) => ({ ...p, legal_name: '' }))
                }}
                placeholder={profileQuery.data?.tenant.name ?? 'e.g. Gosika Mart Pvt. Ltd.'}
                invalid={Boolean(fieldErrors.legal_name)}
                required
              />
            </FormField>
            <FormField label="Registration Number" required error={fieldErrors.registration_number}>
              <Input
                value={registrationNumber}
                onChange={(e) => {
                  setRegistrationNumber(e.target.value)
                  if (fieldErrors.registration_number)
                    setFieldErrors((p) => ({ ...p, registration_number: '' }))
                }}
                placeholder="Company / OCR Registration No."
                invalid={Boolean(fieldErrors.registration_number)}
                required
              />
            </FormField>
            <FormField label="PAN Number" required error={fieldErrors.pan_number}>
              <Input
                value={panNumber}
                onChange={(e) => {
                  setPanNumber(e.target.value)
                  if (fieldErrors.pan_number) setFieldErrors((p) => ({ ...p, pan_number: '' }))
                }}
                placeholder="9-digit PAN"
                invalid={Boolean(fieldErrors.pan_number)}
                required
              />
            </FormField>
            <FormField label="Phone" required error={fieldErrors.phone}>
              <Input
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value)
                  if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: '' }))
                }}
                placeholder="+977-98XXXXXXXX"
                invalid={Boolean(fieldErrors.phone)}
                required
              />
            </FormField>
            <FormField label="Address" required error={fieldErrors.address}>
              <Input
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value)
                  if (fieldErrors.address) setFieldErrors((p) => ({ ...p, address: '' }))
                }}
                placeholder="Street / Ward"
                invalid={Boolean(fieldErrors.address)}
                required
              />
            </FormField>
            <FormField label="City" required error={fieldErrors.city}>
              <Input
                value={city}
                onChange={(e) => {
                  setCity(e.target.value)
                  if (fieldErrors.city) setFieldErrors((p) => ({ ...p, city: '' }))
                }}
                placeholder="Kathmandu"
                invalid={Boolean(fieldErrors.city)}
                required
              />
            </FormField>
            <div className="md:col-span-2 flex items-center gap-3 pt-1">
              <input
                id="vat-registered"
                type="checkbox"
                checked={vatRegistered}
                onChange={(e) => {
                  setVatRegistered(e.target.checked)
                  if (!e.target.checked && fieldErrors.vat_number)
                    setFieldErrors((p) => ({ ...p, vat_number: '' }))
                }}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <label htmlFor="vat-registered" className="text-sm font-medium text-slate-700">
                VAT Registered Business
              </label>
            </div>
            {vatRegistered && (
              <FormField label="VAT Number" required error={fieldErrors.vat_number}>
                <Input
                  value={vatNumber}
                  onChange={(e) => {
                    setVatNumber(e.target.value)
                    if (fieldErrors.vat_number) setFieldErrors((p) => ({ ...p, vat_number: '' }))
                  }}
                  placeholder="VAT Registration Number"
                  invalid={Boolean(fieldErrors.vat_number)}
                  required
                />
              </FormField>
            )}
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Showing available plans for{' '}
            <strong className="text-slate-900">{selectedCategory?.name ?? selectedCode}</strong>.
            Your workspace modules will be activated automatically from the plan you choose.
          </p>
          {plansQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-slate-500">Loading plans...</div>
          ) : plans.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-slate-500">
                No plans are configured for this category yet. Contact Gosika support.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {plans.map((plan) => {
                const isSelected = (selectedPlan?.id ?? null) === plan.id
                return (
                  <Card
                    key={plan.id}
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'border-blue-600 ring-2 ring-blue-100' : 'hover:border-slate-300'
                    }`}
                  >
                    <CardContent className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 font-semibold text-slate-900">
                          <CreditCard className="h-4 w-4 text-blue-600" />
                          {plan.name}
                        </div>
                        {isSelected ? <Badge variant="info">Selected</Badge> : null}
                      </div>
                      <Badge variant="neutral" className="text-[11px]">
                        {plan.business_type_name}
                      </Badge>
                      <p className="text-xs text-slate-600">{plan.description}</p>
                      <div className="pt-1">
                        <span className="text-2xl font-bold text-slate-900">
                          NPR {plan.monthly_price.toLocaleString()}
                        </span>
                        <span className="text-xs text-slate-500"> / month</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Branches: {plan.max_branches ?? 'Unlimited'} · Staff:{' '}
                        {plan.max_staff ?? 'Unlimited'} · Trial: {plan.trial_days} days
                      </p>
                      <div className="pt-2 border-t border-slate-100 space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Modules included in plan
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {plan.included_modules.map((m) => (
                            <Badge key={m} variant="success" className="text-[11px]">
                              {m}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {step === 4 && (
        <Card>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Layers3 className="h-5 w-5 text-blue-600" />
              Confirm Business Configuration
            </div>
            <div className="grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <span className="text-slate-500">Primary Category:</span>{' '}
                <strong className="text-slate-900">{selectedCategory?.name ?? selectedCode}</strong>
              </div>
              <div>
                <span className="text-slate-500">Selected Plan:</span>{' '}
                <strong className="text-blue-700">
                  {selectedPlan ? `${selectedPlan.name} (NPR ${selectedPlan.monthly_price}/mo)` : '-'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Legal Name:</span>{' '}
                <strong className="text-slate-900">{legalName}</strong>
              </div>
              <div>
                <span className="text-slate-500">Registration No.:</span>{' '}
                <strong className="text-slate-900">{registrationNumber}</strong>
              </div>
              <div>
                <span className="text-slate-500">PAN Number:</span>{' '}
                <strong className="text-slate-900">{panNumber}</strong>
              </div>
              <div>
                <span className="text-slate-500">Phone:</span>{' '}
                <strong className="text-slate-900">{phone}</strong>
              </div>
              <div>
                <span className="text-slate-500">Address / City:</span>{' '}
                <strong className="text-slate-900">
                  {address}, {city}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">VAT Registered:</span>{' '}
                <strong className="text-slate-900">
                  {vatRegistered ? `Yes (${vatNumber})` : 'No'}
                </strong>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-500 mb-2">
                Modules Activated by Your Plan (managed by plan entitlement)
              </p>
              <div className="flex flex-wrap gap-2">
                {(selectedPlan?.included_modules ?? []).map((mod) => (
                  <Badge key={mod} variant="success">
                    {mod}
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex items-center justify-between pt-2">
        <Button
          variant="outline"
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          disabled={step === 1}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>

        {step < 4 ? (
          <Button onClick={handleContinue}>
            Continue
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        ) : (
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Activating...' : 'Finish & Activate Workspace'}
          </Button>
        )}
      </div>
    </div>
  )
}
