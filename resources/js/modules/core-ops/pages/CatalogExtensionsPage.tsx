import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Button, Card, CardContent, Input, PageHeader } from '@/components/ui'
import { coreOpsApi } from '../api'

export default function CatalogExtensionsPage() {
  const qc = useQueryClient()
  const [tab, setTab] = useState<'brands' | 'attributes' | 'units'>('brands')

  const [brandName, setBrandName] = useState('')
  const [attrForm, setAttrForm] = useState({ name: '', display_type: 'select' as 'select' | 'color' | 'text', values: '' })
  const [unitForm, setUnitForm] = useState({ from_unit_code: '', to_unit_code: '', factor: '' })

  const brandsQuery = useQuery({ queryKey: ['core-ops', 'brands'], queryFn: coreOpsApi.brands })
  const attrsQuery = useQuery({ queryKey: ['core-ops', 'attributes'], queryFn: coreOpsApi.attributes })
  const unitsQuery = useQuery({ queryKey: ['core-ops', 'unit-conversions'], queryFn: coreOpsApi.unitConversions })

  const addBrand = useMutation({
    mutationFn: () => coreOpsApi.storeBrand({ name: brandName.trim() }),
    onSuccess: () => {
      toast.success('Brand created.')
      setBrandName('')
      qc.invalidateQueries({ queryKey: ['core-ops', 'brands'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const addAttr = useMutation({
    mutationFn: () =>
      coreOpsApi.storeAttribute({
        name: attrForm.name.trim(),
        display_type: attrForm.display_type,
        values: attrForm.values
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      toast.success('Attribute saved.')
      setAttrForm({ name: '', display_type: 'select', values: '' })
      qc.invalidateQueries({ queryKey: ['core-ops', 'attributes'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const addUnit = useMutation({
    mutationFn: () =>
      coreOpsApi.storeUnitConversion({
        from_unit_code: unitForm.from_unit_code.trim(),
        to_unit_code: unitForm.to_unit_code.trim(),
        factor: Number(unitForm.factor),
      }),
    onSuccess: () => {
      toast.success('Unit conversion saved.')
      setUnitForm({ from_unit_code: '', to_unit_code: '', factor: '' })
      qc.invalidateQueries({ queryKey: ['core-ops', 'unit-conversions'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <div className="page-container space-y-6">
      <PageHeader
        title="Brands, Attributes & Units"
        description="Configure multi-industry catalog extensions: brands, variant attributes (size/colour/shade/custom), and unit conversions."
      />

      <div className="inline-flex rounded-lg border border-line bg-surface p-1">
        {(['brands', 'attributes', 'units'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium capitalize ${tab === t ? 'bg-forest text-white' : 'text-muted hover:text-ink'}`}
          >
            {t === 'units' ? 'Unit Conversions' : t}
          </button>
        ))}
      </div>

      {tab === 'brands' && (
        <div className="space-y-4">
          <form
            className="flex gap-2 max-w-md"
            onSubmit={(e) => {
              e.preventDefault()
              if (brandName.trim()) addBrand.mutate()
            }}
          >
            <Input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="New brand name..." />
            <Button type="submit" loading={addBrand.isPending}><Plus className="h-4 w-4" /> Add</Button>
          </form>
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Brand</th>
                    <th className="px-4 py-3 font-medium">Slug</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(brandsQuery.data ?? []).map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-medium text-ink">{b.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted">{b.slug}</td>
                      <td className="px-4 py-3"><Badge variant={b.is_active ? 'success' : 'neutral'}>{b.is_active ? 'Active' : 'Inactive'}</Badge></td>
                    </tr>
                  ))}
                  {(brandsQuery.data ?? []).length === 0 && (
                    <tr><td colSpan={3} className="px-4 py-8 text-center text-muted">No brands added yet.</td></tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'attributes' && (
        <div className="space-y-4">
          <form
            className="grid gap-2 sm:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (attrForm.name.trim()) addAttr.mutate()
            }}
          >
            <Input value={attrForm.name} onChange={(e) => setAttrForm((f) => ({ ...f, name: e.target.value }))} placeholder="Attribute name (e.g. Size, Shade)" />
            <select
              value={attrForm.display_type}
              onChange={(e) => setAttrForm((f) => ({ ...f, display_type: e.target.value as typeof attrForm.display_type }))}
              className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="select">Select</option>
              <option value="color">Colour Swatch</option>
              <option value="text">Free Text</option>
            </select>
            <Input value={attrForm.values} onChange={(e) => setAttrForm((f) => ({ ...f, values: e.target.value }))} placeholder="Values: S, M, L, XL" />
            <Button type="submit" loading={addAttr.isPending}><Plus className="h-4 w-4" /> Add Attribute</Button>
          </form>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(attrsQuery.data ?? []).map((a) => (
              <Card key={a.id}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">{a.name}</span>
                    <Badge variant="info">{a.display_type}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {a.values.map((v) => (
                      <Badge key={v.id} variant="neutral">{v.value}</Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'units' && (
        <div className="space-y-4">
          <form
            className="grid gap-2 sm:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (unitForm.from_unit_code && unitForm.to_unit_code && unitForm.factor) addUnit.mutate()
            }}
          >
            <Input value={unitForm.from_unit_code} onChange={(e) => setUnitForm((f) => ({ ...f, from_unit_code: e.target.value }))} placeholder="From (e.g. carton)" />
            <Input value={unitForm.to_unit_code} onChange={(e) => setUnitForm((f) => ({ ...f, to_unit_code: e.target.value }))} placeholder="To (e.g. pcs)" />
            <Input type="number" step="0.0001" min="0.0001" value={unitForm.factor} onChange={(e) => setUnitForm((f) => ({ ...f, factor: e.target.value }))} placeholder="Factor (e.g. 12)" />
            <Button type="submit" loading={addUnit.isPending}><Plus className="h-4 w-4" /> Save Rule</Button>
          </form>
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Rule</th>
                    <th className="px-4 py-3 font-medium">From</th>
                    <th className="px-4 py-3 font-medium">To</th>
                    <th className="px-4 py-3 text-right font-medium">Factor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(unitsQuery.data ?? []).map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium text-ink">1 {u.from_unit_code} = {Number(u.factor)} {u.to_unit_code}</td>
                      <td className="px-4 py-3 text-muted">{u.from_unit_code}</td>
                      <td className="px-4 py-3 text-muted">{u.to_unit_code}</td>
                      <td className="px-4 py-3 text-right font-semibold text-ink">{Number(u.factor)}</td>
                    </tr>
                  ))}
                  {(unitsQuery.data ?? []).length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-muted">No unit conversions defined yet.</td></tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
