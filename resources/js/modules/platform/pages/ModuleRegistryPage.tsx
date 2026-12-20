import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  FlaskConical,
  Layers3,
  ShieldAlert,
  Wrench,
  Search,
} from 'lucide-react'
import {
  PageHeader,
  Card,
  CardContent,
  Badge,
  Skeleton,
  StatCard,
  Input,
} from '@/components/ui'
import { getData, patchData, normalizeApiError } from '@/lib/api/client'
import type { ModuleItem } from '@/modules/business/api'
import { toast } from 'sonner'

const STATUS_BADGE: Record<string, 'success' | 'warning' | 'info' | 'neutral' | 'danger'> = {
  available: 'success',
  testing: 'warning',
  development: 'info',
  deprecated: 'neutral',
  disabled: 'danger',
}

export default function ModuleRegistryPage() {
  const queryClient = useQueryClient()
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'core' | 'industry'>('all')
  const [search, setSearch] = useState('')

  const query = useQuery({
    queryKey: ['platform', 'modules'],
    queryFn: () => getData<ModuleItem[]>('/platform/modules'),
  })

  const statusMutation = useMutation({
    mutationFn: ({ key, status }: { key: string; status: string }) =>
      patchData(`/platform/modules/${key}`, { status }),
    onSuccess: () => {
      toast.success('Module status updated.')
      queryClient.invalidateQueries({ queryKey: ['platform', 'modules'] })
      queryClient.invalidateQueries({ queryKey: ['platform', 'business-categories'] })
    },
    onError: (err) => toast.error(normalizeApiError(err).message),
  })

  const allModules = query.data ?? []
  const filtered = allModules.filter((mod) => {
    const matchesCat = categoryFilter === 'all' || mod.category === categoryFilter
    const q = search.trim().toLowerCase()
    const matchesSearch =
      !q ||
      mod.name.toLowerCase().includes(q) ||
      mod.module_key.toLowerCase().includes(q) ||
      (mod.description ?? '').toLowerCase().includes(q)
    return matchesCat && matchesSearch
  })

  const availableCount = allModules.filter((m) => m.status === 'available').length
  const testingCount = allModules.filter((m) => m.status === 'testing').length
  const devCount = allModules.filter((m) => m.status === 'development').length

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Platform"
        title="Module Registry"
        description="Manage shared core and industry-specific modules, dependencies, lifecycle states, and tenant adoption."
      />

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Modules"
          value={String(allModules.length)}
          hint={`${allModules.filter((m) => m.category === 'core').length} core · ${allModules.filter((m) => m.category === 'industry').length} industry`}
          icon={<Layers3 className="h-5 w-5" />}
        />
        <StatCard
          label="Available"
          value={String(availableCount)}
          hint="Production ready"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="In Testing"
          value={String(testingCount)}
          hint="QA & validation"
          icon={<FlaskConical className="h-5 w-5" />}
        />
        <StatCard
          label="In Development"
          value={String(devCount)}
          hint="Upcoming modules"
          icon={<Wrench className="h-5 w-5" />}
        />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(['all', 'core', 'industry'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setCategoryFilter(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  categoryFilter === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'all' ? 'All modules' : tab}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search modules or keys…"
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

      {/* Module Grid */}
      {query.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((mod) => (
            <Card key={mod.module_key} className="flex flex-col justify-between transition-shadow hover:shadow-md">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                        <Layers3 className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-slate-900">{mod.name}</h3>
                        <p className="text-[11px] text-slate-500">
                          {mod.module_key} · v{mod.version}
                        </p>
                      </div>
                    </div>
                  </div>
                  <Badge variant={STATUS_BADGE[mod.status] ?? 'neutral'} className="capitalize">
                    {mod.status}
                  </Badge>
                </div>

                <p className="text-xs leading-relaxed text-slate-600 min-h-[36px]">
                  {mod.description}
                </p>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="text-[11px] capitalize">
                    {mod.category}
                  </Badge>
                  <Badge variant="info" className="text-[11px]">
                    {mod.active_tenants ?? 0} active businesses
                  </Badge>
                  {mod.is_core ? (
                    <Badge variant="neutral" className="text-[11px]">
                      Required Core
                    </Badge>
                  ) : null}
                  {mod.is_regulated ? (
                    <Badge variant="danger" className="text-[11px] gap-1">
                      <ShieldAlert className="h-3 w-3" /> Regulated
                    </Badge>
                  ) : null}
                </div>

                <div className="text-[11px] text-slate-500">
                  <span className="font-medium text-slate-700">Dependencies:</span>{' '}
                  {mod.dependencies.length ? mod.dependencies.join(', ') : 'None'}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-[11px] font-medium text-slate-500">Lifecycle status</span>
                  <select
                    value={mod.status}
                    onChange={(e) =>
                      statusMutation.mutate({ key: mod.module_key, status: e.target.value })
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium capitalize text-slate-800"
                  >
                    <option value="development">development</option>
                    <option value="testing">testing</option>
                    <option value="available">available</option>
                    <option value="deprecated">deprecated</option>
                    <option value="disabled">disabled</option>
                  </select>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
