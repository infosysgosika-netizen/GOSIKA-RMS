import { Link } from 'react-router-dom'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'

export function PlanUsageCard() {
  const user = useAuthStore((s) => s.user)
  const tenant = user?.tenant
  const planName = tenant?.plan?.name ?? 'Business'
  const branches = user?.branches?.length ?? 1

  return (
    <div className="rounded-xl border border-line bg-[#FAFBF8] p-3.5">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-accent">
          <Sparkles className="h-3 w-3" /> {planName} plan
        </span>
        <Link
          to="/app/billing"
          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-forest hover:underline"
        >
          Manage <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>
      <p className="mt-1.5 truncate text-[11px] text-muted">{tenant?.name ?? 'GOSIKA RMS workspace'}</p>
      <div className="mt-2.5">
        <div className="h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-forest" style={{ width: `${Math.min(100, branches * 25)}%` }} />
        </div>
        <p className="mt-1.5 text-[10px] text-muted">{branches} active branch{branches === 1 ? '' : 'es'}</p>
      </div>
    </div>
  )
}
