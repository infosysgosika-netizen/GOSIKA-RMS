import { Check, Users } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { ErrorState, Spinner } from '@/components/ui/states'
import { cn, titleCase } from '@/lib/utils'
import type { RestaurantTable, TableStatus } from '@/types'

interface TablePickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tables: RestaurantTable[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  selectedTableId: number | null
  onSelect: (table: RestaurantTable) => void
}

const STATUS_VARIANT: Record<TableStatus, 'success' | 'accent' | 'info' | 'warning'> = {
  available: 'success',
  occupied: 'accent',
  reserved: 'info',
  cleaning: 'warning',
}

export function TablePicker({
  open,
  onOpenChange,
  tables,
  loading,
  error,
  onRetry,
  selectedTableId,
  onSelect,
}: TablePickerProps) {
  const availableCount = tables.filter((table) => table.status === 'available').length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="flex max-h-[92dvh] flex-col overflow-hidden p-4 sm:p-6">
        <DialogHeader className="mb-3 shrink-0 sm:mb-4">
          <DialogTitle>Choose a table</DialogTitle>
          <DialogDescription>
            {availableCount} of {tables.length} tables are available on this floor.
            Occupied tables can only be resumed from Open bills.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Spinner />
          </div>
        ) : error ? (
          <ErrorState
            title="Could not load the floor"
            description="The table plan is unavailable right now."
            onRetry={onRetry}
          />
        ) : tables.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-[#FAFBF8] px-5 py-10 text-center">
            <p className="text-sm font-semibold text-ink">No tables configured</p>
            <p className="mt-1 text-[13px] text-muted">
              Add tables in Tables &amp; floor before taking dine-in orders.
            </p>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-2.5 overflow-y-auto pr-1 scrollbar-thin sm:grid-cols-3 sm:gap-3 md:grid-cols-4">
            {tables.map((table) => {
              const selected = table.id === selectedTableId
              const selectable = table.status === 'available' || selected
              return (
                <button
                  key={table.id}
                  type="button"
                  disabled={!selectable}
                  onClick={() => {
                    onSelect(table)
                    onOpenChange(false)
                  }}
                  aria-pressed={selected}
                  className={cn(
                    'relative flex min-h-[96px] flex-col items-start justify-between rounded-xl border p-3.5 text-left transition-all',
                    selected
                      ? 'border-forest bg-soft ring-1 ring-forest/20'
                      : selectable
                        ? 'border-line bg-surface hover:-translate-y-0.5 hover:border-forest/30 hover:shadow-card'
                        : 'cursor-not-allowed border-line bg-canvas opacity-65',
                  )}
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <div>
                      <p className="text-xl font-semibold leading-none tracking-[-0.02em] text-ink">
                        {table.number}
                      </p>
                      <p className="mt-1 max-w-[120px] truncate text-[11px] text-muted">
                        {table.name || 'Table'}
                      </p>
                    </div>
                    {selected ? (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-forest text-white">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2 flex w-full flex-wrap items-center gap-1.5">
                    <Badge variant={STATUS_VARIANT[table.status]} dot>
                      {titleCase(table.status)}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                      <Users className="h-3 w-3" /> {table.capacity}
                    </span>
                  </div>
                  {table.active_order ? (
                    <p className="mt-1 w-full truncate text-[10px] font-medium text-accent-600">
                      {table.active_order.order_number}
                    </p>
                  ) : null}
                </button>
              )
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
