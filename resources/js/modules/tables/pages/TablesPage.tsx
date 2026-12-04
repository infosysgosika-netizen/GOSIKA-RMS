import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Armchair,
  Edit3,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { PERMISSIONS } from '@/lib/permissions'
import { cn, formatNumber } from '@/lib/utils'
import { normalizeApiError } from '@/lib/api/client'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from '@/components/ui'
import type { TableStatus } from '@/types'
import { diningAreaApi, diningAreaKeys, tableApi, tableKeys } from '@/modules/tables/api'
import type { DiningAreaRecord, TableRecord } from '@/modules/tables/types'
import { TableCard, TABLE_STATUS_META } from '@/modules/tables/components/TableCard'
import { TableDetailDialog } from '@/modules/tables/components/TableDetailDialog'
import { TableFormDialog } from '@/modules/tables/components/TableFormDialog'
import { DiningAreaFormDialog } from '@/modules/tables/components/DiningAreaFormDialog'

const SUMMARY_STATUSES: TableStatus[] = ['available', 'occupied', 'reserved', 'cleaning']

export default function TablesPage() {
  const queryClient = useQueryClient()
  const currency = useAuthStore((s) => s.user?.tenant?.currency ?? 'NPR')
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.TABLE_MANAGE))

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [tableFormOpen, setTableFormOpen] = useState(false)
  const [editingTable, setEditingTable] = useState<TableRecord | null>(null)
  const [tableAreaId, setTableAreaId] = useState<number | undefined>(undefined)
  const [areaFormOpen, setAreaFormOpen] = useState(false)
  const [editingArea, setEditingArea] = useState<DiningAreaRecord | null>(null)
  const [deletingTable, setDeletingTable] = useState<TableRecord | null>(null)
  const [deletingArea, setDeletingArea] = useState<DiningAreaRecord | null>(null)

  const areasQuery = useQuery({
    queryKey: diningAreaKeys.list(),
    queryFn: () => diningAreaApi.list(),
    placeholderData: (previous) => previous,
  })

  const tablesQuery = useQuery({
    queryKey: tableKeys.list(),
    queryFn: () => tableApi.list(),
    placeholderData: (previous) => previous,
  })

  const areas = useMemo(() => areasQuery.data?.data ?? [], [areasQuery.data])
  const tables = useMemo(() => tablesQuery.data?.data ?? [], [tablesQuery.data])
  const loading = areasQuery.isLoading || tablesQuery.isLoading
  const error = areasQuery.isError || tablesQuery.isError
  const errorMessage = areasQuery.isError
    ? normalizeApiError(areasQuery.error).message
    : normalizeApiError(tablesQuery.error).message

  const sortedAreas = useMemo(
    () => [...areas].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    [areas],
  )

  const groups = useMemo(
    () =>
      sortedAreas.map((area) => ({
        area,
        tables: tables.filter((table) => table.dining_area_id === area.id),
      })),
    [sortedAreas, tables],
  )

  const unassigned = useMemo(
    () => tables.filter((table) => !areas.some((area) => area.id === table.dining_area_id)),
    [tables, areas],
  )

  const counts = useMemo(() => {
    const base: Record<string, number> = { total: tables.length }
    SUMMARY_STATUSES.forEach((status) => {
      base[status] = tables.filter((table) => table.status === status).length
    })
    return base
  }, [tables])

  const selectedTable = tables.find((table) => table.id === selectedId) ?? null
  const selectedAreaName = selectedTable
    ? areas.find((area) => area.id === selectedTable.dining_area_id)?.name
    : undefined

  const deleteTableMutation = useMutation({
    mutationFn: (id: number) => tableApi.remove(id),
    onSuccess: () => {
      toast.success('Table deleted')
      setDeletingTable(null)
      queryClient.invalidateQueries({ queryKey: tableKeys.all })
      queryClient.invalidateQueries({ queryKey: diningAreaKeys.all })
    },
    onError: (mutationError) => toast.error(normalizeApiError(mutationError).message),
  })

  const deleteAreaMutation = useMutation({
    mutationFn: (id: number) => diningAreaApi.remove(id),
    onSuccess: () => {
      toast.success('Dining area deleted')
      setDeletingArea(null)
      queryClient.invalidateQueries({ queryKey: diningAreaKeys.all })
      queryClient.invalidateQueries({ queryKey: tableKeys.all })
    },
    onError: (mutationError) => toast.error(normalizeApiError(mutationError).message),
  })

  const refresh = () => {
    areasQuery.refetch()
    tablesQuery.refetch()
  }

  const openAddTable = (areaId?: number) => {
    setEditingTable(null)
    setTableAreaId(areaId)
    setTableFormOpen(true)
  }

  const openEditTable = (table: TableRecord) => {
    setEditingTable(table)
    setTableAreaId(undefined)
    setTableFormOpen(true)
  }

  const openAddArea = () => {
    setEditingArea(null)
    setAreaFormOpen(true)
  }

  const openEditArea = (area: DiningAreaRecord) => {
    setEditingArea(area)
    setAreaFormOpen(true)
  }

  return (
    <div className="page-container">
      <PageHeader
        eyebrow="Operations"
        title="Tables & floor"
        description="Live floor status across every dining area. Open a table to update its status, share the QR link or jump into the active order."
        actions={
          <>
            <Button variant="secondary" onClick={refresh} disabled={areasQuery.isFetching || tablesQuery.isFetching}>
              <RefreshCw
                className={cn('h-4 w-4', (areasQuery.isFetching || tablesQuery.isFetching) && 'animate-spin')}
              />
              Refresh
            </Button>
            {canManage ? (
              <>
                <Button variant="secondary" onClick={openAddArea}>
                  <LayoutGrid className="h-4 w-4" /> Add area
                </Button>
                <Button onClick={() => openAddTable()}>
                  <Plus className="h-4 w-4" /> Add table
                </Button>
              </>
            ) : null}
          </>
        }
      >
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <SummaryChip label="Total tables" value={counts.total} tone="neutral" />
          <SummaryChip label="Available" value={counts.available} tone="available" />
          <SummaryChip label="Occupied" value={counts.occupied} tone="occupied" />
          <SummaryChip label="Reserved" value={counts.reserved} tone="reserved" />
          {counts.cleaning > 0 ? <SummaryChip label="Cleaning" value={counts.cleaning} tone="cleaning" /> : null}
        </div>
      </PageHeader>

      {error ? (
        <Card>
          <ErrorState description={errorMessage} onRetry={refresh} />
        </Card>
      ) : loading ? (
        <div className="space-y-6">
          {Array.from({ length: 2 }).map((_, section) => (
            <section key={section}>
              <Skeleton className="mb-3 h-5 w-40" />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-[166px] w-full rounded-xl" />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : areas.length === 0 && tables.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Armchair />}
            title="Your floor is empty"
            description="Start by creating a dining area, then add tables so staff can seat guests and track orders."
            action={
              canManage ? (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="secondary" onClick={openAddArea}>
                    <LayoutGrid className="h-4 w-4" /> Add dining area
                  </Button>
                  <Button onClick={() => openAddTable()}>
                    <Plus className="h-4 w-4" /> Add table
                  </Button>
                </div>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="space-y-7">
          {groups.map(({ area, tables: areaTables }) => (
            <section key={area.id}>
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[15px] font-semibold text-ink">{area.name}</h2>
                    <Badge variant="forest">{formatNumber(areaTables.length)} tables</Badge>
                    <span className="inline-flex items-center gap-3 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        {formatNumber(areaTables.reduce((sum, table) => sum + Number(table.capacity || 0), 0))} seats
                      </span>
                    </span>
                  </div>
                  {area.description ? <p className="mt-1 text-xs text-muted">{area.description}</p> : null}
                </div>
                {canManage ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Manage ${area.name}`}>
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuLabel>Area actions</DropdownMenuLabel>
                      <DropdownMenuItem onSelect={() => openAddTable(area.id)}>
                        <Plus className="h-4 w-4 text-muted" /> Add table here
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => openEditArea(area)}>
                        <Edit3 className="h-4 w-4 text-muted" /> Edit dining area
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="danger" onSelect={() => setDeletingArea(area)}>
                        <Trash2 className="h-4 w-4" /> Delete area
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </div>

              {areaTables.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface/60 px-6 py-8 text-center">
                  <p className="text-sm font-medium text-ink">No tables in this area yet</p>
                  <p className="mt-1 text-xs text-muted">Add a table to start using this space.</p>
                  {canManage ? (
                    <Button variant="secondary" size="sm" className="mt-3" onClick={() => openAddTable(area.id)}>
                      <Plus className="h-3.5 w-3.5" /> Add table
                    </Button>
                  ) : null}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                  {areaTables.map((table) => (
                    <TableCard
                      key={table.id}
                      table={table}
                      currency={currency}
                      onClick={() => setSelectedId(table.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          ))}

          {unassigned.length > 0 ? (
            <section>
              <div className="mb-3 flex items-center gap-2">
                <h2 className="text-[15px] font-semibold text-ink">Unassigned tables</h2>
                <Badge variant="warning">{unassigned.length}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {unassigned.map((table) => (
                  <TableCard
                    key={table.id}
                    table={table}
                    currency={currency}
                    onClick={() => setSelectedId(table.id)}
                  />
                ))}
              </div>
            </section>
          ) : null}

          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-surface px-4 py-3 text-[11px] text-muted">
            <span className="font-semibold uppercase tracking-[0.06em]">Legend</span>
            {SUMMARY_STATUSES.map((status) => (
              <span key={status} className="inline-flex items-center gap-1.5">
                <span className={cn('h-2 w-2 rounded-full', TABLE_STATUS_META[status].dot)} />
                {TABLE_STATUS_META[status].label}
              </span>
            ))}
          </div>
        </div>
      )}

      <TableDetailDialog
        table={selectedTable}
        areaName={selectedAreaName}
        open={Boolean(selectedTable)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null)
        }}
        canManage={canManage}
        onEdit={openEditTable}
        onDelete={(table) => setDeletingTable(table)}
      />

      <TableFormDialog
        open={tableFormOpen}
        onOpenChange={(open) => {
          setTableFormOpen(open)
          if (!open) {
            setEditingTable(null)
            setTableAreaId(undefined)
          }
        }}
        table={editingTable}
        areas={areas}
        defaultAreaId={tableAreaId}
      />

      <DiningAreaFormDialog
        open={areaFormOpen}
        onOpenChange={(open) => {
          setAreaFormOpen(open)
          if (!open) setEditingArea(null)
        }}
        area={editingArea}
      />

      <ConfirmDialog
        open={Boolean(deletingTable)}
        onOpenChange={(open) => {
          if (!open) setDeletingTable(null)
        }}
        title={`Delete table ${deletingTable?.number ?? ''}?`}
        description={
          deletingTable?.active_order
            ? 'This table has an active order. Close or move the order before deleting the table.'
            : 'The table and its QR link will be removed from the floor.'
        }
        confirmLabel="Delete table"
        loading={deleteTableMutation.isPending}
        onConfirm={() => {
          if (deletingTable) deleteTableMutation.mutate(deletingTable.id)
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingArea)}
        onOpenChange={(open) => {
          if (!open) setDeletingArea(null)
        }}
        title={`Delete ${deletingArea?.name ?? 'dining area'}?`}
        description={
          deletingArea?.tables_count
            ? `${deletingArea.tables_count} table(s) belong to this area. Move or delete them first to avoid orphaned tables.`
            : 'Tables inside this area will become unassigned.'
        }
        confirmLabel="Delete area"
        loading={deleteAreaMutation.isPending}
        onConfirm={() => {
          if (deletingArea) deleteAreaMutation.mutate(deletingArea.id)
        }}
      />
    </div>
  )
}

function SummaryChip({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone: 'neutral' | TableStatus
}) {
  const dot =
    tone === 'neutral'
      ? 'bg-forest'
      : TABLE_STATUS_META[tone as TableStatus]?.dot ?? 'bg-muted'
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs shadow-sm">
      <span className={cn('h-1.5 w-1.5 rounded-full', dot)} />
      <span className="font-semibold tabular-nums text-ink">{formatNumber(value)}</span>
      <span className="text-muted">{label}</span>
    </span>
  )
}
