import { useQueryClient } from '@tanstack/react-query'
import { Building2, Check, ChevronsUpDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuthStore } from '@/stores/auth-store'

import { cn } from '@/lib/utils'

export function BranchSwitcher({
  dark,
  compact,
  className,
  nameClassName,
}: {
  dark?: boolean
  compact?: boolean
  className?: string
  nameClassName?: string
}) {
  const branches = useAuthStore((s) => s.user?.branches ?? [])
  const activeBranchId = useAuthStore((s) => s.activeBranchId)
  const setActiveBranch = useAuthStore((s) => s.setActiveBranch)
  const queryClient = useQueryClient()
  const active = branches.find((b) => b.id === activeBranchId) ?? branches[0]

  if (branches.length === 0) {
    return (
      <span className={cn(dark ? 'text-xs text-white/50' : 'text-xs text-muted', className)}>
        No branch assigned
      </span>
    )
  }

  const change = (id: number) => {
    setActiveBranch(id)
    queryClient.invalidateQueries()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            dark
              ? 'flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/10'
              : 'flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink shadow-sm transition-colors hover:bg-canvas',
            className,
          )}
        >
          <Building2 className={dark ? 'h-3.5 w-3.5 shrink-0 text-lime' : 'h-3.5 w-3.5 shrink-0 text-forest'} />
          {!compact ? (
            <span className={cn('max-w-[150px] truncate', nameClassName)}>
              {active?.name ?? 'Select branch'}
            </span>
          ) : null}
          <ChevronsUpDown className={dark ? 'h-3 w-3 shrink-0 text-white/40' : 'h-3 w-3 shrink-0 text-muted'} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>Active branch</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {branches.map((branch) => (
          <DropdownMenuItem key={branch.id} onSelect={() => change(branch.id)}>
            <Building2 className="h-4 w-4 text-muted" />
            <span className="flex-1 truncate">{branch.name}</span>
            {branch.id === active?.id ? <Check className="h-3.5 w-3.5 text-forest" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
