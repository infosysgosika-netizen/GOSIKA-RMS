import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, FileCheck2 } from 'lucide-react'
import { PageHeader, Card, CardContent, Badge, Button, FormField, Input } from '@/components/ui'
import { api } from '@/lib/api/client'
import { toast } from 'sonner'

export default function FiscalOverviewPage() {
  const queryClient = useQueryClient()
  const [legalName, setLegalName] = useState('')
  const [panNumber, setPanNumber] = useState('')
  const [vatRegistered, setVatRegistered] = useState(false)

  const profileQuery = useQuery({
    queryKey: ['fiscal', 'profile'],
    queryFn: async () => {
      const res = await api.get<any>('/fiscal/taxpayer-profile').then((r) => r.data.data)
      if (res.profile) {
        setLegalName(res.profile.legal_name ?? '')
        setPanNumber(res.profile.pan_number ?? '')
        setVatRegistered(Boolean(res.profile.vat_registered))
      }
      return res
    },
  })

  const invoicesQuery = useQuery({
    queryKey: ['fiscal', 'invoices'],
    queryFn: () => api.get<any>('/fiscal/invoices').then((r) => r.data.data?.data ?? []),
  })

  const saveMutation = useMutation({
    mutationFn: () =>
      api.put('/fiscal/taxpayer-profile', {
        legal_name: legalName,
        pan_number: panNumber || undefined,
        vat_registered: vatRegistered,
      }),
    onSuccess: () => {
      toast.success('Taxpayer profile updated.')
      queryClient.invalidateQueries({ queryKey: ['fiscal', 'profile'] })
    },
    onError: (err: any) => toast.error(err?.response?.data?.message || 'Save failed.'),
  })

  const invoices: any[] = invoicesQuery.data ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tax & Fiscal Billing"
        description="Internal immutable fiscal invoices, sequential numbering, and taxpayer configuration."
      />

      <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">IRD CBMS Integration Status: Pending Official Verification</p>
          <p className="text-xs mt-0.5">
            Internal immutable invoices, SHA-256 audit chains, and reprint tracking are active. Live
            CBMS submission is intentionally disabled until official IRD specifications and sandbox
            credentials are verified.
          </p>
        </div>
      </div>

      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Taxpayer Profile</h2>
            <Badge variant="outline">
              {profileQuery.data?.ird_integration_status ?? 'unverified_pending_official_spec'}
            </Badge>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <FormField label="Legal Business Name" required>
              <Input value={legalName} onChange={(e) => setLegalName(e.target.value)} />
            </FormField>
            <FormField label="PAN Number">
              <Input value={panNumber} onChange={(e) => setPanNumber(e.target.value)} />
            </FormField>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="fiscal-vat"
              type="checkbox"
              checked={vatRegistered}
              onChange={(e) => setVatRegistered(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            <label htmlFor="fiscal-vat" className="text-sm text-slate-700">
              VAT Registered
            </label>
          </div>
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving...' : 'Save Taxpayer Profile'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <div className="border-b border-slate-200 px-6 py-4 flex items-center gap-2 font-semibold text-slate-900">
            <FileCheck2 className="h-4 w-4 text-blue-600" />
            Fiscal Invoice Register
          </div>
          {invoices.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No finalized fiscal invoices yet.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Fiscal #</th>
                  <th className="px-4 py-3">Taxable</th>
                  <th className="px-4 py-3">VAT</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Prints</th>
                  <th className="px-4 py-3">CBMS Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 font-medium">{inv.fiscal_number}</td>
                    <td className="px-4 py-3">NPR {Number(inv.taxable_amount).toFixed(2)}</td>
                    <td className="px-4 py-3">NPR {Number(inv.tax_amount).toFixed(2)}</td>
                    <td className="px-4 py-3 font-semibold">
                      NPR {Number(inv.total_amount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">{inv.print_count}</td>
                    <td className="px-4 py-3">
                      <Badge variant="warning">{inv.cbms_status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
