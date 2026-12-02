import { useState } from 'react'
import { CalendarRange } from 'lucide-react'
import { Button, Input, Select } from '@/components/ui'
import { dateRangeFor, todayISO } from '@/lib/utils'
import type { BranchSummary } from '@/types'
import type { DashboardFilters, DashboardPreset } from '../types'

interface Props {
  value: DashboardFilters
  branches: BranchSummary[]
  onChange: (next: DashboardFilters) => void
}

const PRESETS: Array<{ key: DashboardPreset; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This week' },
  { key: 'month', label: 'This month' },
  { key: 'custom', label: 'Custom' },
]

function detectPreset(filters: DashboardFilters): DashboardPreset {
  for (const preset of PRESETS) {
    if (preset.key === 'custom') continue
    const range = dateRangeFor(preset.key)
    if (range.from === filters.from && range.to === filters.to) return preset.key
  }
  return 'custom'
}

export function DashboardFiltersBar({ value, branches, onChange }: Props) {
  const [preset, setPreset] = useState<DashboardPreset>(() => detectPreset(value))

  const applyPreset = (next: DashboardPreset) => {
    setPreset(next)
    if (next === 'custom') return
    const range = dateRangeFor(next)
    onChange({ ...value, ...range })
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 shadow-card lg:flex-row lg:items-end lg:justify-between">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((item) => (
          <Button
            key={item.key}
            size="sm"
            variant={preset === item.key ? 'primary' : 'secondary'}
            onClick={() => applyPreset(item.key)}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[180px_180px_220px]">
        <label className="field">
          <span className="field-label">From</span>
          <div className="relative">
            <CalendarRange className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
            <Input
              type="date"
              value={value.from}
              max={value.to || todayISO()}
              className="pl-9"
              onChange={(e) => {
                setPreset('custom')
                onChange({ ...value, from: e.target.value })
              }}
            />
          </div>
        </label>
        <label className="field">
          <span className="field-label">To</span>
          <div className="relative">
            <CalendarRange className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
            <Input
              type="date"
              value={value.to}
              min={value.from}
              max={todayISO()}
              className="pl-9"
              onChange={(e) => {
                setPreset('custom')
                onChange({ ...value, to: e.target.value })
              }}
            />
          </div>
        </label>
        <label className="field">
          <span className="field-label">Branch</span>
          <Select
            value={value.branch_id == null ? 'all' : String(value.branch_id)}
            onChange={(e) => onChange({ ...value, branch_id: e.target.value === 'all' ? 'all' : Number(e.target.value) })}
          >
            <option value="all">All accessible branches</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </Select>
        </label>
      </div>
    </div>
  )
}
