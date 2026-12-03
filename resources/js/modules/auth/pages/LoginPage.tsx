import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, Mail, ShieldCheck, Utensils, BarChart3, ChefHat } from 'lucide-react'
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
  { label: 'Super Admin', email: 'admin@gosika.test', icon: ShieldCheck },
  { label: 'Owner', email: 'owner@spicegarden.test', icon: Utensils },
  { label: 'Cashier', email: 'cashier@spicegarden.test', icon: BarChart3 },
]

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
    setValue('email', email)
    setValue('password', 'Password123!')
    setFormError(null)
  }

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-forest-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage:
              'radial-gradient(ellipse at 20% 10%, #5EFF00 0%, transparent 45%), radial-gradient(ellipse at 90% 80%, #E87532 0%, transparent 40%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '56px 56px',
          }}
        />

        <div className="relative">
          <Logo variant="light" size="lg" showTagline />
        </div>

        <div className="relative max-w-lg">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-lime">
            <span className="h-1.5 w-1.5 rounded-full bg-lime" />
            Restaurant Operating System
          </p>
          <h1 className="text-[40px] font-semibold leading-[1.08] tracking-[-0.03em] xl:text-[46px]">
            Every table, ticket and till — running on one platform.
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/60">
            GOSIKA RMS connects your front of house, kitchen and back office with real-time
            data, so every service runs sharper than the last.
          </p>

          <div className="mt-9 grid grid-cols-3 gap-4 border-t border-white/10 pt-7">
            {[
              { icon: Utensils, title: 'POS & Orders', copy: 'Fast, touch-first billing' },
              { icon: ChefHat, title: 'Kitchen Display', copy: 'Live ticket routing' },
              { icon: BarChart3, title: 'Analytics', copy: 'Decisions from real data' },
            ].map((feature) => (
              <div key={feature.title}>
                <feature.icon className="mb-2 h-4 w-4 text-lime" />
                <p className="text-xs font-semibold text-white">{feature.title}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-white/45">{feature.copy}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-end justify-between gap-6">
          <blockquote className="max-w-sm border-l-2 border-lime/60 pl-4">
            <p className="text-[13px] leading-relaxed text-white/70">
              “We replaced three systems with GOSIKA RMS. Service is faster and our month-end
              numbers finally match the floor.”
            </p>
            <footer className="mt-2 text-[11px] text-white/40">
              Restaurant Group Operator · Kathmandu
            </footer>
          </blockquote>
          <p className="text-[10px] uppercase tracking-[0.14em] text-white/25">
            Built by GOSIKA INFOSYS
          </p>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 lg:px-10">
          <div className="lg:hidden">
            <Logo />
          </div>
          <p className="hidden text-xs text-muted lg:block">Secure workspace sign-in</p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-muted">
            <Lock className="h-3 w-3" /> 256-bit TLS
          </span>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 pb-10 pt-4 sm:px-10">
          <div className="w-full max-w-[420px]">
            <h2 className="text-[26px] font-semibold tracking-[-0.02em] text-ink">Sign in to GOSIKA RMS</h2>
            <p className="mt-1.5 text-sm text-muted">
              Use your workspace credentials. Access is scoped to your restaurant and role.
            </p>

            {formError ? (
              <div className="mt-5 rounded-lg border border-danger/20 bg-red-50 px-3.5 py-3 text-[13px] text-danger">
                {formError}
              </div>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
              <FormField label="Work email" htmlFor="email" required error={errors.email?.message}>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@restaurant.com"
                    className="pl-9"
                    invalid={Boolean(errors.email)}
                    {...register('email')}
                  />
                </div>
              </FormField>

              <FormField label="Password" htmlFor="password" required error={errors.password?.message}>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="pl-9 pr-10"
                    invalid={Boolean(errors.password)}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted transition-colors hover:bg-canvas hover:text-ink"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </FormField>

              <div className="flex items-center justify-between">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-line accent-[#173D32]"
                    {...register('remember')}
                  />
                  Keep me signed in
                </label>
                <Link to="/forgot-password" className="text-xs font-semibold text-forest hover:underline">
                  Forgot password?
                </Link>
              </div>

              <Button type="submit" size="lg" className="w-full" loading={login.isPending}>
                Sign in to workspace
              </Button>
            </form>

            <div className="mt-7 rounded-xl border border-line bg-surface p-3.5 shadow-card">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                Demo accounts · password <span className="font-mono text-forest">Password123!</span>
              </p>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => fillDemo(account.email)}
                    className="flex flex-col items-center gap-1 rounded-lg border border-line bg-[#FAFBF8] px-2 py-2.5 text-center transition-colors hover:border-forest/30 hover:bg-soft"
                  >
                    <account.icon className="h-3.5 w-3.5 text-forest" />
                    <span className="text-[11px] font-semibold text-ink">{account.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-6 text-center text-[11px] leading-relaxed text-muted">
              By signing in you agree to the GOSIKA RMS acceptable use policy. <br className="hidden sm:block" />
              Need a workspace?{' '}
              <a href="mailto:sales@gosika.com" className="font-semibold text-forest hover:underline">
                Talk to sales
              </a>
            </p>
          </div>
        </div>

        <div className="border-t border-line px-6 py-4 text-center text-[10px] text-muted lg:px-10">
          © {new Date().getFullYear()} GOSIKA INFOSYS PVT. LTD. · GOSIKA RMS is a commercial product.
        </div>
      </div>
    </div>
  )
}
