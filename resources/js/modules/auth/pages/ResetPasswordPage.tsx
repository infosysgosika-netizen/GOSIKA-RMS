import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, KeyRound } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Logo } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { authApi } from '@/modules/auth/api'
import { normalizeApiError } from '@/lib/api/client'

const schema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters'),
    password_confirmation: z.string().min(8, 'Confirm your password'),
  })
  .refine((values) => values.password === values.password_confirmation, {
    path: ['password_confirmation'],
    message: 'Passwords do not match',
  })

type FormValues = z.infer<typeof schema>

export default function ResetPasswordPage() {
  const [params] = useSearchParams()
  const [complete, setComplete] = useState(false)
  const [loading, setLoading] = useState(false)
  const email = params.get('email') ?? ''
  const token = params.get('token') ?? ''
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const onSubmit = async (values: FormValues) => {
    if (!email || !token) {
      toast.error('This password link is invalid. Request a new one.')
      return
    }

    setLoading(true)
    try {
      await authApi.resetPassword({ email, token, ...values })
      setComplete(true)
    } catch (error) {
      toast.error(normalizeApiError(error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <div className="px-6 py-5 sm:px-10">
        <Logo />
      </div>
      <div className="flex flex-1 items-center justify-center px-6 pb-16">
        <div className="w-full max-w-[420px]">
          {complete ? (
            <div className="card p-7 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-soft text-forest">
                <KeyRound className="h-5 w-5" />
              </div>
              <h1 className="text-xl font-semibold text-ink">Password set</h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Your password has been updated. If this was your initial owner setup, your email is verified too. You can now sign in.
              </p>
              <Link to="/login" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:underline">
                <ArrowLeft className="h-4 w-4" /> Back to sign in
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-ink">Set a new password</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                Choose a password with at least 8 characters. This secure link expires in 60 minutes.
              </p>
              <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
                <FormField label="New password" htmlFor="password" required error={errors.password?.message}>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    invalid={Boolean(errors.password)}
                    {...register('password')}
                  />
                </FormField>
                <FormField
                  label="Confirm password"
                  htmlFor="password_confirmation"
                  required
                  error={errors.password_confirmation?.message}
                >
                  <Input
                    id="password_confirmation"
                    type="password"
                    autoComplete="new-password"
                    invalid={Boolean(errors.password_confirmation)}
                    {...register('password_confirmation')}
                  />
                </FormField>
                <Button type="submit" size="lg" className="w-full" loading={loading}>
                  Set password
                </Button>
              </form>
              <Link to="/forgot-password" className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-forest">
                <ArrowLeft className="h-4 w-4" /> Request another link
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
