import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import {
  PageHeader,
  Card,
  CardContent,
  Badge,
  Button,
  Skeleton,
  FormField,
  Input,
} from '@/components/ui'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getData, patchData, postData, normalizeApiError } from '@/lib/api/client'
import type { BusinessType, ModuleItem } from '@/modules/business/api'

interface CategoryDraft {
  id?: number
  code: string
  name: string
  description: string
  status: 'active' | 'inactive'
  default_modules: string[]
  available_modules: string[]
}

export default function BusinessCategoriesPage() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<CategoryDraft | null>(null)

  const categoriesQuery = useQuery({
    queryKey: ['platform', 'business-categories'],
    queryFn: () => getData<BusinessType[]>('/platform/business-categories'),
  })

  const modulesQuery = useQuery({
    queryKey: ['platform', 'modules'],
    queryFn: () => getData<ModuleItem[]>('/platform/modules'),
  })

  const saveMutation = useMutation({
    mutationFn: (draft: CategoryDraft) => {
      if (draft.id) {
        return patchData<BusinessType>(`/platform/business-categories/${draft.id}`, {
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          status: draft.status,
          default_modules: draft.default_modules,
          available_modules: draft.available_modules,
        })
      }
      return postData<BusinessType>('/platform/business-categories', {
        code: draft.code.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
        name: draft.name.trim(),
        description: draft.description.trim() || null,
        status: draft.status,
        default_modules: draft.default_modules,
        available_modules: draft.available_modules,
      })
    },
    onSuccess: () => {
      toast.success('Business category saved.')
      setEditing(null)
      queryClient.invalidateQueries({ queryKey: ['platform', 'business-categories'] })
      queryClient.invalidateQueries({ queryKey: ['platform', 'plan-features'] })
    },
    onError: (err) => toast.error(normalizeApiError(err).message),
  })

  const categories = categoriesQuery.data ?? []
  const modules = modulesQuery.data ?? []

  const toggleModule = (field: 'default_modules' | 'available_modules', key: string) => {
    setEditing((prev) => {
      if (!prev) return prev
      const exists = prev[field].includes(key)
      const nextList = exists ? prev[field].filter((k) => k !== key) : [...prev[field], key]
      return { ...prev, [field]: nextList }
    })
  }

  return (
    <div className="page-container space-y-6">
      <PageHeader
        eyebrow="Platform"
        title="Business Categories"
        description="Configure supported industry categories, their default modules, and optional modules available in plans."
        actions={
          <Button
            onClick={() =>
              setEditing({
                code: '',
                name: '',
                description: '',
                status: 'active',
                default_modules: ['core', 'catalog', 'sales', 'finance'],
                available_modules: [],
              })
            }
          >
            <Plus className="h-4 w-4" /> New category
          </Button>
        }
      />

      {categoriesQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <Card key={cat.id} className="flex flex-col justify-between">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <Building2 className="h-4 w-4 text-blue-600" />
                      {cat.name}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">{cat.code}</p>
                  </div>
                  <Badge variant={cat.status === 'active' ? 'success' : 'neutral'}>
                    {cat.tenant_profiles_count ?? 0} businesses
                  </Badge>
                </div>

                <p className="text-xs text-slate-600 min-h-[32px]">{cat.description}</p>

                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Default modules
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {(cat.default_modules ?? []).map((m) => (
                      <Badge key={m} variant="info" className="text-[11px]">
                        {m}
                      </Badge>
                    ))}
                  </div>
                </div>

                {(cat.available_modules ?? []).length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Optional add-on modules
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {(cat.available_modules ?? []).map((m) => (
                        <Badge key={m} variant="outline" className="text-[11px]">
                          {m}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="pt-2 border-t border-slate-100">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setEditing({
                        id: cat.id,
                        code: cat.code,
                        name: cat.name,
                        description: cat.description ?? '',
                        status: cat.status,
                        default_modules: cat.default_modules ?? [],
                        available_modules: cat.available_modules ?? [],
                      })
                    }
                  >
                    <Pencil className="h-3.5 w-3.5" /> Manage modules
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? `Edit ${editing.name}` : 'Create business category'}
            </DialogTitle>
            <DialogDescription>
              Select which modules are enabled by default and which are optional for plans in this category.
            </DialogDescription>
          </DialogHeader>

          {editing ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault()
                saveMutation.mutate(editing)
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Category name" required>
                  <Input
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    required
                  />
                </FormField>
                <FormField label="Category code" required>
                  <Input
                    value={editing.code}
                    disabled={Boolean(editing.id)}
                    onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                    placeholder="e.g. bakery"
                    required
                  />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label="Description" className="sm:col-span-2">
                  <Input
                    value={editing.description}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  />
                </FormField>
                <FormField label="Status">
                  <select
                    value={editing.status}
                    onChange={(e) =>
                      setEditing({ ...editing, status: e.target.value as 'active' | 'inactive' })
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </FormField>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  Module mapping (changes immediately update Plans & Onboarding)
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {modules.map((mod) => {
                    const isDef = editing.default_modules.includes(mod.module_key)
                    const isOpt = editing.available_modules.includes(mod.module_key)
                    return (
                      <div
                        key={mod.module_key}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {mod.name}{' '}
                            <span className="font-normal text-slate-500">({mod.module_key})</span>
                          </p>
                          <p className="text-[11px] text-slate-500">{mod.description}</p>
                        </div>
                        <div className="flex items-center gap-4">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isDef}
                              disabled={mod.is_core}
                              onChange={() => toggleModule('default_modules', mod.module_key)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600"
                            />
                            <span>Default</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isOpt}
                              disabled={mod.is_core}
                              onChange={() => toggleModule('available_modules', mod.module_key)}
                              className="h-4 w-4 rounded border-slate-300 text-slate-700"
                            />
                            <span>Optional</span>
                          </label>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={saveMutation.isPending}>
                  Save category
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
