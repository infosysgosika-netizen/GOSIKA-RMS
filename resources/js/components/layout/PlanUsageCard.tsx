import { Link } from 'react-router-dom'
import { ArrowUpRight, Building2, Sparkles } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'

export function PlanUsageCard() {
  const user = useAuthStore((s) => s.user)
  const tenant = user?.tenant
  const planName = tenant?.plan?.name ?? 'No plan'
  const branches = user?.branches?.length ?? 0

  return (
    <div className="rounded-xl border border-line bg-[#FAFBF8] p-3.5">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-accent">
          <Sparkles className="h-3 w-3" /> {planName}
        </span>
        <Link
          to="/app/billing"
          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-forest hover:underline"
        >
          Manage <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>
      <p className="mt-1.5 truncate text-[11px] font-medium text-ink">
        {tenant?.name ?? 'GOSIKA RMS workspace'}
      </p>
      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
        <Building2 className="h-3.5 w-3.5 shrink-0" />
        <span>
          {branches} active branch{branches === 1 ? '' : 'es'}
        </span>
      </div>
    </div>
  )
}
