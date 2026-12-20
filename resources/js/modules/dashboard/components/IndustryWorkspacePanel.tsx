import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react'
import { Badge, Card, CardContent } from '@/components/ui'
import { getIndustryWorkspace } from '@/config/industry-workspaces'

export function IndustryWorkspacePanel({ businessType }: { businessType?: string | null }) {
  const ws = getIndustryWorkspace(businessType)

  return (
    <Card className="border-line bg-surface">
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant="info">{ws.label}</Badge>
              {ws.isRegulated ? <Badge variant="warning">Regulated Category</Badge> : null}
            </div>
            <p className="mt-1.5 text-xs text-muted">{ws.description}</p>
          </div>
        </div>

        {ws.workspaceNotice ? (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{ws.workspaceNotice}</span>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3">
          {ws.highlights.map((item) => (
            <div
              key={item.title}
              className="rounded-lg border border-line bg-canvas/60 px-3 py-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">{item.title}</span>
                {item.status === 'live' ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Live
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700">
                    <Clock className="h-3.5 w-3.5" /> Planned
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{item.detail}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
