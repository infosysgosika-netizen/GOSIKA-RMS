import { useQuery } from '@tanstack/react-query'
import { Activity, CheckCircle2, XCircle } from 'lucide-react'
import { PageHeader, Card, CardContent, Badge, StatCard } from '@/components/ui'
import { getData } from '@/lib/api/client'

export default function SystemHealthPage() {
  const query = useQuery({
    queryKey: ['platform', 'system-health'],
    queryFn: () => getData<any>('/platform/system-health'),
  })

  const health = query.data
  const checks = health?.checks ?? {}

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Health"
        description="Live diagnostic overview of Gosika platform services."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Platform Status"
          value={health?.status ?? '...'}
          icon={<Activity className="h-5 w-5" />}
        />
        <StatCard
          label="Total Businesses"
          value={String(health?.summary?.total_tenants ?? 0)}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="Business Categories"
          value={String(health?.summary?.business_categories ?? 0)}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="Registered Modules"
          value={String(health?.summary?.registered_modules ?? 0)}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {Object.entries(checks).map(([key, value]: [string, any]) => {
          const ok = value?.status === 'ok' || Boolean(value?.connection)
          return (
            <Card key={key}>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="font-semibold capitalize text-slate-900">{key}</p>
                  <p className="text-xs text-slate-500">
                    {value?.connection ? `Driver: ${value.connection}` : value?.status}
                  </p>
                </div>
                {ok ? (
                  <Badge className="bg-emerald-600">Healthy</Badge>
                ) : (
                  <Badge variant="danger" className="gap-1">
                    <XCircle className="h-3 w-3" /> Issue
                  </Badge>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
