import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Save } from 'lucide-react'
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
  Skeleton,
  Textarea,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { PERMISSIONS } from '@/lib/permissions'
import { useAuthStore } from '@/stores/auth-store'
import { billingApi, type BillingProfilePayload } from '../api'

const schema = z.object({
  billing_name: z.string().trim().min(1, 'Billing name is required'),
  billing_email: z.string().trim().email('Enter a valid billing email'),
  billing_phone: z.string().trim(),
  billing_address: z.string().trim(),
  tax_number: z.string().trim(),
})

type FormValues = z.infer<typeof schema>

export default function BillingProfilePage() {
  const queryClient = useQueryClient()
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SUBSCRIPTION_MANAGE))

  const query = useQuery({
    queryKey: ['billing', 'profile'],
    queryFn: billingApi.getProfile,
  })

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      billing_name: '',
      billing_email: '',
      billing_phone: '',
      billing_address: '',
      tax_number: '',
    },
  })

  useEffect(() => {
    if (query.data) {
      form.reset({
        billing_name: query.data.billing_name ?? query.data.company_name ?? '',
        billing_email: query.data.billing_email ?? '',
        billing_phone: query.data.billing_phone ?? query.data.phone ?? '',
        billing_address: query.data.billing_address ?? query.data.address ?? '',
        tax_number: query.data.tax_number ?? query.data.tax_id ?? '',
      })
    }
  }, [query.data, form])

  const saveMutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload: BillingProfilePayload = {
        billing_name: values.billing_name,
        billing_email: values.billing_email,
        billing_phone: values.billing_phone,
        billing_address: values.billing_address,
        tax_number: values.tax_number,
      }
      return billingApi.updateProfile(payload)
    },
    onSuccess: () => {
      toast.success('Billing profile updated.')
      queryClient.invalidateQueries({ queryKey: ['billing', 'profile'] })
      queryClient.invalidateQueries({ queryKey: ['billing'] })
    },
    onError: (error) => {
      const normalized = normalizeApiError(error)
      toast.error(normalized.message)
      Object.entries(normalized.errors).forEach(([field, messages]) => {
        if (field in form.getValues() && messages[0]) {
          form.setError(field as keyof FormValues, { message: messages[0] })
        }
      })
    },
  })

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Billing Profile"
        description="Manage the legal name, contact details, address, and tax number shown on your invoices."
        actions={
          <Link to="/app/billing">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" /> Back to Billing
            </Button>
          </Link>
        }
      />

      {query.isLoading ? (
        <Card>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
      ) : query.isError ? (
        <ErrorState
          title="Could not load billing profile"
          description={normalizeApiError(query.error).message}
          onRetry={() => query.refetch()}
        />
      ) : (
        <form onSubmit={form.handleSubmit((values) => saveMutation.mutate(values))}>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Invoice &amp; Tax Details</CardTitle>
                <CardDescription>
                  These details appear in the Bill To section of all future invoices and receipts.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Billing Name"
                required
                error={form.formState.errors.billing_name?.message}
              >
                <Input
                  {...form.register('billing_name')}
                  placeholder="Registered restaurant or company name"
                  disabled={!canManage}
                />
              </FormField>

              <FormField
                label="Billing Email"
                required
                error={form.formState.errors.billing_email?.message}
              >
                <Input
                  type="email"
                  {...form.register('billing_email')}
                  placeholder="accounts@restaurant.com"
                  disabled={!canManage}
                />
              </FormField>

              <FormField
                label="Billing Phone"
                error={form.formState.errors.billing_phone?.message}
              >
                <Input
                  {...form.register('billing_phone')}
                  placeholder="+977-9800000000"
                  disabled={!canManage}
                />
              </FormField>

              <FormField
                label="Tax / PAN / VAT Number"
                error={form.formState.errors.tax_number?.message}
              >
                <Input
                  {...form.register('tax_number')}
                  placeholder="e.g. 601234567"
                  disabled={!canManage}
                />
              </FormField>

              <div className="sm:col-span-2">
                <FormField
                  label="Billing Address"
                  error={form.formState.errors.billing_address?.message}
                >
                  <Textarea
                    rows={3}
                    {...form.register('billing_address')}
                    placeholder="Street address, city, country"
                    disabled={!canManage}
                  />
                </FormField>
              </div>
            </CardContent>
            {canManage ? (
              <CardFooter>
                <Button type="submit" loading={saveMutation.isPending}>
                  <Save className="h-4 w-4" /> Save billing profile
                </Button>
              </CardFooter>
            ) : null}
          </Card>
        </form>
      )}
    </div>
  )
}
