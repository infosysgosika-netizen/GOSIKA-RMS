import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRightLeft } from 'lucide-react'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Select,
  Spinner,
} from '@/components/ui'
import { cn } from '@/lib/utils'
import { tableApi, tableKeys } from '@/modules/tables/api'

interface TransferTableDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentTableId?: number | null
  loading?: boolean
  onConfirm: (tableId: number) => void
}

export function TransferTableDialog({
  open,
  onOpenChange,
  currentTableId,
  loading = false,
  onConfirm,
}: TransferTableDialogProps) {
  const [tableId, setTableId] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setTableId(0)
      setError(null)
    }
  }, [open])

  const tablesQuery = useQuery({
    queryKey: tableKeys.list({ per_page: 100 }),
    queryFn: () => tableApi.list({ per_page: 100 }),
    enabled: open,
  })

  const tables = (tablesQuery.data?.data ?? []).filter((table) => table.id !== currentTableId)

  const submit = () => {
    if (!tableId) {
      setError('Choose a destination table.')
      return
    }
    setError(null)
    onConfirm(tableId)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-soft text-forest">
            <ArrowRightLeft className="h-5 w-5" />
          </div>
          <DialogTitle>Transfer table</DialogTitle>
          <DialogDescription>
            Move this order to another table. The current table is released automatically.
          </DialogDescription>
        </DialogHeader>

        {tablesQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted">
            <Spinner className="h-4 w-4" /> Loading tables…
          </div>
        ) : tablesQuery.isError ? (
          <p className="rounded-lg border border-danger/20 bg-red-50 px-3 py-2.5 text-xs text-danger">
            Could not load tables. Close the dialog and try again.
          </p>
        ) : tables.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line bg-[#FAFBF8] px-3 py-5 text-center text-xs text-muted">
            No other tables are available to transfer to.
          </p>
        ) : (
          <FormField label="Destination table" required error={error ?? undefined}>
            <Select
              value={tableId || ''}
              invalid={Boolean(error)}
              onChange={(event) => {
                setTableId(Number(event.target.value))
                setError(null)
              }}
            >
              <option value="">Choose a table</option>
              {tables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name ? `${table.number} · ${table.name}` : `Table ${table.number}`} — {table.capacity} seats
                  {table.status !== 'available' ? ` (${table.status})` : ''}
                </option>
              ))}
            </Select>
          </FormField>
        )}

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button loading={loading} onClick={submit} disabled={tables.length === 0}>
            <ArrowRightLeft className={cn('h-4 w-4')} /> Transfer order
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
