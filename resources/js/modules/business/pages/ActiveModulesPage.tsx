import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { CreditCard, Layers3, Lock, ShieldAlert } from 'lucide-react'
import { PageHeader, Card, CardContent, Badge, Skeleton } from '@/components/ui'
import { businessApi } from '@/modules/business/api'
import { useAuthStore } from '@/stores/auth-store'

export default function ActiveModulesPage() {
  const planName = useAuthStore((s) => s.user?.tenant?.plan?.name)
  const modulesQuery = useQuery({
    queryKey: ['business', 'modules'],
    queryFn: () => businessApi.modules(),
  })

  const allModules = modulesQuery.data ?? []
  const modules = allModules.filter((mod) => mod.enabled)

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Workspace"
        title="Plan Modules"
        description="Only modules enabled by your active subscription plan and business category are shown."
        actions={
          <Link
            to="/app/billing"
            className="inline-flex items-center rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <CreditCard className="mr-2 h-4 w-4" />
            Change / Upgrade Plan
          </Link>
        }
      />

      <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
        <Lock className="h-4 w-4 shrink-0" />
        <span>
          Current plan: <strong>{planName ?? 'Active Plan'}</strong>. Modules are managed by your
          subscription plan and cannot be toggled manually. To unlock additional modules, upgrade
          your plan or contact your administrator.
        </span>
      </div>

      {modulesQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {modules.map((mod) => (
            <Card key={mod.module_key} className="flex flex-col justify-between">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <Layers3 className="h-4 w-4 text-blue-600" />
                    {mod.name}
                  </div>
                  <Badge variant="success">Included</Badge>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{mod.description}</p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="outline" className="text-[11px] capitalize">
                    {mod.category}
                  </Badge>
                  {mod.is_core && (
                    <Badge variant="info" className="text-[11px]">
                      Core
                    </Badge>
                  )}
                  {mod.is_regulated && (
                    <Badge variant="danger" className="text-[11px] gap-1">
                      <ShieldAlert className="h-3 w-3" /> Regulated
                    </Badge>
                  )}
                </div>
                {mod.dependencies.length > 0 && (
                  <p className="text-[11px] text-slate-500">
                    Requires: {mod.dependencies.join(', ')}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
