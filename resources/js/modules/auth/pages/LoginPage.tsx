import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Store,
  Shirt,
  Smartphone,
  Truck,
  UtensilsCrossed,
  BarChart3,
  Layers3,
  ReceiptText,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Logo } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { useLogin } from '@/modules/auth/hooks'
import { useAuthStore } from '@/stores/auth-store'
import { normalizeApiError } from '@/lib/api/client'

const schema = z.object({
  email: z.string().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  remember: z.boolean().optional(),
})

type LoginForm = z.infer<typeof schema>

const DEMO_ACCOUNTS = [
  {
    label: 'Super Admin',
    org: 'Platform Control Center',
    email: 'admin@gosika.test',
    badge: 'Platform',
    icon: ShieldCheck,
    color: 'text-slate-900 bg-slate-100 border-slate-200',
  },
  {
    label: 'Spice Garden',
    org: 'Restaurant & Cafe',
    email: 'owner@spicegarden.test',
    badge: 'Restaurant',
    icon: UtensilsCrossed,
    color: 'text-amber-700 bg-amber-50 border-amber-200',
  },
  {
    label: 'Everest Mart',
    org: 'General Store & Retail',
    email: 'owner@everestmart.test',
    badge: 'Retail',
    icon: Store,
    color: 'text-blue-700 bg-blue-50 border-blue-200',
  },
  {
    label: 'Himalayan Threads',
    org: 'Fashion & Clothing',
    email: 'owner@himalayanthreads.test',
    badge: 'Fashion',
    icon: Shirt,
    color: 'text-purple-700 bg-purple-50 border-purple-200',
  },
  {
    label: 'TechZone Nepal',
    org: 'Electronics & Mobile',
    email: 'owner@techzone.test',
    badge: 'Electronics',
    icon: Smartphone,
    color: 'text-sky-700 bg-sky-50 border-sky-200',
  },
  {
    label: 'Koshi Wholesale',
    org: 'Wholesale & Distribution',
    email: 'owner@koshiwholesale.test',
    badge: 'Wholesale',
    icon: Truck,
    color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
]

const DEMO_PASSWORD = 'Password123!'

export default function LoginPage() {
  const login = useLogin()
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', remember: true },
  })

  useEffect(() => {
    if (token && user) {
      navigate(user.is_platform_admin ? '/platform' : '/app', { replace: true })
    }
  }, [token, user, navigate])

  const onSubmit = (values: LoginForm) => {
    setFormError(null)
    login.mutate(values, {
      onError: (error) => setFormError(normalizeApiError(error).message),
    })
  }

  const fillDemo = (email: string) => {
    setValue('email', email, { shouldValidate: true })
    setValue('password', DEMO_PASSWORD, { shouldValidate: true })
    setFormError(null)
  }

  return (
    <div className="grid min-h-screen bg-[#F8FAFC] lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-[#111827] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(ellipse at 15% 15%, #2563EB 0%, transparent 50%), radial-gradient(ellipse at 85% 85%, #16A34A 0%, transparent 45%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />

        <div className="relative">
          <Logo variant="light" size="lg" showTagline />
        </div>

        <div className="relative max-w-lg">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-300">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
            Multi-Industry Business OS
          </p>
          <h1 className="text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] xl:text-[44px]">
            One platform for every business, branch and bill in Nepal.
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-slate-300">
            From restaurants and general stores to fashion, electronics, and wholesale distribution
            — GOSIKA unifies POS, inventory, ledgers, billing, and platform administration.
          </p>

          <div className="mt-9 grid grid-cols-3 gap-4 border-t border-white/10 pt-7">
            {[
              { icon: Layers3, title: '14 Categories', copy: 'Modular industry suite' },
              { icon: ReceiptText, title: 'POS & Billing', copy: 'Retail, dining & fiscal' },
              { icon: BarChart3, title: 'Live Analytics', copy: 'Multi-branch insights' },
            ].map((feature) => (
              <div key={feature.title}>
                <feature.icon className="mb-2 h-4 w-4 text-blue-400" />
                <p className="text-xs font-semibold text-white">{feature.title}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{feature.copy}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center justify-between text-xs text-slate-400">
          <span>GOSIKA INFOSYS PVT. LTD.</span>
          <span>Nepal · Multi-Tenant SaaS</span>
        </div>
      </div>

      {/* Sign in + Quick Test Mockup Panel */}
      <div className="flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden">
            <Logo size="md" showTagline />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in</h2>
              <p className="mt-1 text-sm text-slate-500">
                Access your Gosika Business or Platform Admin workspace.
              </p>
            </div>

            {formError ? (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {formError}
              </div>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <FormField label="Email address" htmlFor="email" required error={errors.email?.message}>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@company.com"
                    className="pl-9"
                    invalid={Boolean(errors.email)}
                    {...register('email')}
                  />
                </div>
              </FormField>

              <FormField label="Password" htmlFor="password" required error={errors.password?.message}>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="pl-9 pr-10"
                    invalid={Boolean(errors.password)}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </FormField>

              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    {...register('remember')}
                  />
                  Remember me
                </label>
                <Link to="/forgot-password" className="font-medium text-blue-600 hover:underline">
                  Forgot password?
                </Link>
              </div>

              <Button
                type="submit"
                className="w-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
                loading={login.isPending}
              >
                Sign in to workspace
              </Button>
            </form>
          </div>

          {/* Quick-fill Test Mockup Accounts */}
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Test Accounts (Password: <code className="text-slate-900">Password123!</code>)
              </p>
              <span className="text-[10px] font-medium text-slate-400">Click to fill</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => fillDemo(acc.email)}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40"
                  >
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${acc.color}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">{acc.label}</p>
                      <p className="truncate text-[10px] text-slate-500">{acc.org}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
