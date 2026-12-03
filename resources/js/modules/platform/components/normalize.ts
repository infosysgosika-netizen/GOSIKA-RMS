import type { PlanDistributionDatum, SeriesPoint } from '../types'

export function seriesValue(point: SeriesPoint): number {
  return Number(point.revenue ?? point.amount ?? point.value ?? 0)
}

export function seriesCount(point: SeriesPoint): number {
  return Number(point.restaurants ?? point.count ?? point.value ?? 0)
}

export function seriesLabel(point: SeriesPoint): string {
  return point.label ?? point.month ?? point.period ?? point.date ?? ''
}

export function distributionLabel(item: PlanDistributionDatum): string {
  return item.plan ?? item.name ?? item.label ?? 'Unassigned'
}

export function distributionValue(item: PlanDistributionDatum): number {
  return Number(item.count ?? item.value ?? item.subscribers ?? 0)
}
