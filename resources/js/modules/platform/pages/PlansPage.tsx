import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Layers3, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { CardSkeleton } from '@/components/ui/skeleton'
import { PageHeader } from '@/components/ui/page-header'
import { normalizeApiError } from '@/lib/api/client'
import type { SubscriptionPlan } from '@/types'
import { platformApi } from '../api'
import type { PlanPayload } from '../types'
import { BusinessCategorySelect } from '../components/BusinessCategorySelect'
import { PlanCard } from '../components/PlanCard'
import { PlanFormDialog } from '../components/PlanFormDialog'

export default function PlansPage() {
  const queryClient = useQueryClient()
  const [formOpen, setFormOpen] = useState(false)
  const [businessType, setBusinessType] = useState('')
  const [editing, setEditing] = useState<SubscriptionPlan | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SubscriptionPlan | null>(null)

  const plans = useQuery({
    queryKey: ['platform', 'plans', businessType || 'all'],
    queryFn: () => platformApi.listPlans(businessType ? { business_type: businessType } : undefined),
  })
  const featureCatalog = useQuery({
    queryKey: ['platform', 'plan-features', 'all'],
    queryFn: () => platformApi.listPlanFeatures(),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['platform', 'plans'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions'] })
    queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] })
  }

  const save = useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: PlanPayload }) =>
      id ? platformApi.updatePlan(id, payload) : platformApi.createPlan(payload),
    onSuccess: (plan, variables) => {
      toast.success(variables.id ? `${plan.name} updated` : `${plan.name} created`)
      setFormOpen(false)
      setEditing(null)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const remove = useMutation({
    mutationFn: (id: number) => platformApi.deletePlan(id),
    onSuccess: () => {
      toast.success('Plan deleted')
      setDeleteTarget(null)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const duplicate = useMutation({
    mutationFn: (id: number) => platformApi.duplicatePlan(id),
    onSuccess: (plan) => {
      toast.success(`Duplicated as ${plan.name}`)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const archive = useMutation({
    mutationFn: (id: number) => platformApi.archivePlan(id),
    onSuccess: (plan) => {
      toast.success(`${plan.name} archived`)
      invalidate()
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })

  const data = plans.data ?? []
  const subscriberTotal = data.reduce((sum, plan) => sum + (plan.subscribers_count ?? 0), 0)

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Platform"
        title="Plans & pricing"
        description={`${data.length} plan${data.length === 1 ? '' : 's'} · ${subscriberTotal} active subscriber${
          subscriberTotal === 1 ? '' : 's'
        } across the platform.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <BusinessCategorySelect
              value={businessType}
              onChange={setBusinessType}
              className="sm:w-52"
            />
            <Button
              disabled={featureCatalog.isLoading || featureCatalog.isError}
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> Create plan
            </Button>
          </div>
        }
      />

      {plans.isLoading || featureCatalog.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <CardSkeleton key={index} />
          ))}
        </div>
      ) : plans.isError || featureCatalog.isError ? (
        <Card>
          <ErrorState
            title={plans.isError ? 'Could not load plans' : 'Could not load package features'}
            description={normalizeApiError(plans.isError ? plans.error : featureCatalog.error).message}
            onRetry={() => {
              void plans.refetch()
              void featureCatalog.refetch()
            }}
          />
        </Card>
      ) : data.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Layers3 />}
            title="No plans yet"
            description="Create your first plan so businesses can subscribe."
            action={
              <Button
                disabled={featureCatalog.isError || featureCatalog.isLoading}
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                <Plus className="h-4 w-4" /> Create plan
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              onEdit={(value) => {
                setEditing(value)
                setFormOpen(true)
              }}
              onDelete={(value) => setDeleteTarget(value)}
              onDuplicate={(value) => duplicate.mutate(value.id)}
              onArchive={(value) => archive.mutate(value.id)}
            />
          ))}
        </div>
      )}

      <PlanFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditing(null)
        }}
        plan={editing}
        featureCatalog={featureCatalog.data ?? []}
        submitting={save.isPending}
        onSubmit={(payload) => save.mutate({ id: editing?.id, payload })}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title={deleteTarget ? `Delete ${deleteTarget.name}?` : 'Delete plan?'}
        description="Plans with active subscribers cannot be deleted. This action cannot be undone."
        confirmLabel="Delete plan"
        variant="danger"
        loading={remove.isPending}
        onConfirm={() => {
          if (deleteTarget) remove.mutate(deleteTarget.id)
        }}
      />
    </div>
  )
}
