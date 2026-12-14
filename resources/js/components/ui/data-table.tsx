import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/ui/states'
import { TableSkeleton } from '@/components/ui/skeleton'
import { ChevronDown, ChevronUp, ChevronsUpDown, Inbox } from 'lucide-react'

export interface Column<T> {
  key: string
  header: React.ReactNode
  cell: (row: T) => React.ReactNode
  sortable?: boolean
  align?: 'left' | 'center' | 'right'
  className?: string
  headerClassName?: string
  /** Hide the column below the given breakpoint to keep tablet layouts usable. */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl'
}

export interface SortState {
  key: string
  dir: 'asc' | 'desc'
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[] | undefined
  loading?: boolean
  rowKey: (row: T) => string | number
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: React.ReactNode
  emptyIcon?: React.ReactNode
  onRowClick?: (row: T) => void
  sort?: SortState | null
  onSortChange?: (key: string) => void
  footer?: React.ReactNode
  dense?: boolean
  className?: string
  mobileCard?: (row: T) => React.ReactNode
}

const HIDE_CLASS: Record<NonNullable<Column<unknown>['hideBelow']>, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
}

const ALIGN_CLASS = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
}

export function DataTable<T>({
  columns,
  data,
  loading,
  rowKey,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
  emptyAction,
  emptyIcon,
  onRowClick,
  sort,
  onSortChange,
  footer,
  dense,
  className,
  mobileCard,
}: DataTableProps<T>) {
  if (loading) {
    return (
      <div className={cn('w-full overflow-hidden', className)}>
        <TableSkeleton columns={Math.min(columns.length, 6)} />
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className={cn('w-full', className)}>
        <EmptyState
          icon={emptyIcon ?? <Inbox />}
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
        />
      </div>
    )
  }

  return (
    <div className={cn('w-full', className)}>
      {mobileCard ? (
        <div className="space-y-3 p-3 md:hidden">
          {data.map((row) => (
            <div
              key={rowKey(row)}
              role={onRowClick ? 'button' : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              className={cn(
                'rounded-xl border border-line bg-surface p-3 shadow-card',
                onRowClick && 'cursor-pointer',
              )}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={
                onRowClick
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onRowClick(row)
                      }
                    }
                  : undefined
              }
            >
              {mobileCard(row)}
            </div>
          ))}
        </div>
      ) : null}
      <div className={cn('overflow-x-auto', mobileCard && 'hidden md:block')}>
        <table className="data-table">
        <thead>
          <tr>
            {columns.map((column) => {
              const isSorted = sort?.key === column.key
              return (
                <th
                  key={column.key}
                  className={cn(
                    ALIGN_CLASS[column.align ?? 'left'],
                    column.hideBelow && HIDE_CLASS[column.hideBelow],
                    column.headerClassName,
                  )}
                  aria-sort={isSorted ? (sort?.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  {column.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => onSortChange(column.key)}
                      className={cn(
                        'inline-flex items-center gap-1 transition-colors hover:text-ink',
                        isSorted && 'text-ink',
                      )}
                    >
                      {column.header}
                      {isSorted ? (
                        sort?.dir === 'asc' ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )
                      ) : (
                        <ChevronsUpDown className="h-3 w-3 opacity-50" />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr
              key={rowKey(row)}
              className={cn(onRowClick && 'cursor-pointer')}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={
                onRowClick
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onRowClick(row)
                      }
                    }
                  : undefined
              }
              tabIndex={onRowClick ? 0 : undefined}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn(
                    ALIGN_CLASS[column.align ?? 'left'],
                    column.hideBelow && HIDE_CLASS[column.hideBelow],
                    dense && 'py-2.5',
                    column.className,
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer ? (
          <tfoot>
            <tr>
              <td colSpan={columns.length} className="border-t border-line bg-[#FAFBF8] px-4 py-3">
                {footer}
              </td>
            </tr>
          </tfoot>
        ) : null}
        </table>
      </div>
    </div>
  )
}
