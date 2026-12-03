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

export function BranchSwitcher({ dark, compact }: { dark?: boolean; compact?: boolean }) {
  const branches = useAuthStore((s) => s.user?.branches ?? [])
  const activeBranchId = useAuthStore((s) => s.activeBranchId)
  const setActiveBranch = useAuthStore((s) => s.setActiveBranch)
  const queryClient = useQueryClient()
  const active = branches.find((b) => b.id === activeBranchId) ?? branches[0]

  if (branches.length === 0) {
    return (
      <span className={dark ? 'text-xs text-white/50' : 'text-xs text-muted'}>No branch assigned</span>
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
          className={
            dark
              ? 'flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/10'
              : 'flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink shadow-sm transition-colors hover:bg-canvas'
          }
        >
          <Building2 className={dark ? 'h-3.5 w-3.5 text-lime' : 'h-3.5 w-3.5 text-forest'} />
          {!compact ? <span className="max-w-[150px] truncate">{active?.name ?? 'Select branch'}</span> : null}
          <ChevronsUpDown className={dark ? 'h-3 w-3 text-white/40' : 'h-3 w-3 text-muted'} />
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
