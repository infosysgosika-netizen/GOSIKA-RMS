import { useEffect, useState } from 'react'
import { Controller, useForm, type Resolver } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Save, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { ImageUploadField } from '@/components/media/ImageUploadField'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  PageHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { useAuthStore } from '@/stores/auth-store'
import { authApi, type ChangePasswordPayload, type UpdateProfilePayload } from '../api'

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(120),
  email: z.string().trim().email('Enter a valid email address').max(255),
  phone: z.string().max(32).default(''),
  avatar_url: z.string().default(''),
  current_password: z.string().optional(),
})

const passwordSchema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password'),
    password: z.string().min(8, 'Use at least 8 characters'),
    password_confirmation: z.string().min(1, 'Confirm your new password'),
  })
  .refine((values) => values.password === values.password_confirmation, {
    message: 'Passwords do not match',
    path: ['password_confirmation'],
  })

export default function AccountSecurityPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((state) => state.user)
  const setUser = useAuthStore((state) => state.setUser)
  const [avatarUploading, setAvatarUploading] = useState(false)

  const profileForm = useForm<UpdateProfilePayload>({
    resolver: zodResolver(profileSchema) as Resolver<UpdateProfilePayload>,
    defaultValues: {
      name: user?.name ?? '',
      email: user?.email ?? '',
      phone: user?.phone ?? '',
      avatar_url: user?.avatar_url ?? '',
      current_password: '',
    },
  })
  const passwordForm = useForm<ChangePasswordPayload>({
    resolver: zodResolver(passwordSchema) as Resolver<ChangePasswordPayload>,
    defaultValues: { current_password: '', password: '', password_confirmation: '' },
  })

  useEffect(() => {
    if (!user) return
    profileForm.reset({
      name: user.name,
      email: user.email,
      phone: user.phone ?? '',
      avatar_url: user.avatar_url ?? '',
      current_password: '',
    })
  }, [user, profileForm])

  const profileMutation = useMutation({
    mutationFn: authApi.updateProfile,
    onSuccess: (updatedUser) => {
      setUser(updatedUser)
      queryClient.setQueryData(['auth', 'me'], updatedUser)
      profileForm.reset({
        name: updatedUser.name,
        email: updatedUser.email,
        phone: updatedUser.phone ?? '',
        avatar_url: updatedUser.avatar_url ?? '',
        current_password: '',
      })
      toast.success('Account information updated')
    },
    onError: (error) => {
      const normalized = normalizeApiError(error)
      Object.entries(normalized.errors).forEach(([field, messages]) => {
        if (field in profileForm.getValues()) {
          profileForm.setError(field as keyof UpdateProfilePayload, { message: messages[0] })
        }
      })
      toast.error(normalized.message)
    },
  })

  const passwordMutation = useMutation({
    mutationFn: authApi.changePassword,
    onSuccess: (result) => {
      passwordForm.reset()
      toast.success(result.message)
    },
    onError: (error) => {
      const normalized = normalizeApiError(error)
      Object.entries(normalized.errors).forEach(([field, messages]) => {
        if (field in passwordForm.getValues()) {
          passwordForm.setError(field as keyof ChangePasswordPayload, { message: messages[0] })
        }
      })
      toast.error(normalized.message)
    },
  })

  const emailChanged = profileForm.watch('email').trim().toLowerCase() !== user?.email.toLowerCase()
  const submitProfile = (values: UpdateProfilePayload) => {
    if (emailChanged && !values.current_password) {
      profileForm.setError('current_password', { message: 'Enter your current password to change your email.' })
      return
    }

    profileMutation.mutate(values)
  }

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow={user?.is_platform_admin ? 'Super Admin' : user?.tenant?.name}
        title="Account & security"
        description="Manage your personal information, profile photo, and sign-in password."
      />

      <Tabs defaultValue="profile" className="space-y-4">
        <TabsList>
          <TabsTrigger value="profile"><UserRound className="h-4 w-4" /> Personal information</TabsTrigger>
          <TabsTrigger value="security"><KeyRound className="h-4 w-4" /> Security</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle>Personal information</CardTitle>
              <CardDescription>These details are used for your account and notifications.</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-5" onSubmit={profileForm.handleSubmit(submitProfile)}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Full name" required error={profileForm.formState.errors.name?.message}>
                    <Input {...profileForm.register('name')} invalid={!!profileForm.formState.errors.name} />
                  </FormField>
                  <FormField label="Email address" required error={profileForm.formState.errors.email?.message}>
                    <Input type="email" {...profileForm.register('email')} invalid={!!profileForm.formState.errors.email} />
                  </FormField>
                  <FormField label="Phone number" error={profileForm.formState.errors.phone?.message}>
                    <Input {...profileForm.register('phone')} />
                  </FormField>
                  <Controller
                    control={profileForm.control}
                    name="avatar_url"
                    render={({ field }) => (
                      <ImageUploadField
                        label="Profile photo"
                        folder="avatars"
                        uploadEndpoint="/auth/profile/avatar"
                        previewName={profileForm.watch('name')}
                        value={field.value ?? ''}
                        onChange={field.onChange}
                        error={profileForm.formState.errors.avatar_url?.message}
                        onUploadingChange={setAvatarUploading}
                      />
                    )}
                  />
                </div>
                {emailChanged ? (
                  <FormField
                    label="Current password"
                    required
                    error={profileForm.formState.errors.current_password?.message}
                    hint="Confirm your password to change your sign-in email."
                  >
                    <Input
                      type="password"
                      autoComplete="current-password"
                      {...profileForm.register('current_password')}
                      invalid={!!profileForm.formState.errors.current_password}
                    />
                  </FormField>
                ) : null}
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    loading={profileMutation.isPending}
                    disabled={!profileForm.formState.isDirty || avatarUploading}
                  >
                    <Save className="h-4 w-4" /> Save personal information
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security">
          <Card>
            <CardHeader>
              <CardTitle>Change password</CardTitle>
              <CardDescription>Use your current password to confirm the change. Other active sessions will be signed out.</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="max-w-xl space-y-4"
                onSubmit={passwordForm.handleSubmit((values) => passwordMutation.mutate(values))}
              >
                <FormField label="Current password" required error={passwordForm.formState.errors.current_password?.message}>
                  <Input
                    type="password"
                    autoComplete="current-password"
                    {...passwordForm.register('current_password')}
                    invalid={!!passwordForm.formState.errors.current_password}
                  />
                </FormField>
                <FormField label="New password" required error={passwordForm.formState.errors.password?.message}>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    {...passwordForm.register('password')}
                    invalid={!!passwordForm.formState.errors.password}
                  />
                </FormField>
                <FormField
                  label="Confirm new password"
                  required
                  error={passwordForm.formState.errors.password_confirmation?.message}
                >
                  <Input
                    type="password"
                    autoComplete="new-password"
                    {...passwordForm.register('password_confirmation')}
                    invalid={!!passwordForm.formState.errors.password_confirmation}
                  />
                </FormField>
                <div className="flex justify-end">
                  <Button type="submit" loading={passwordMutation.isPending}>
                    <KeyRound className="h-4 w-4" /> Update password
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
