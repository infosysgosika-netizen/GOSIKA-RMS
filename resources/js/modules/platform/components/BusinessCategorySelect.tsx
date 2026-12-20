import { useQuery } from '@tanstack/react-query'
import { Select } from '@/components/ui/input'
import { getData } from '@/lib/api/client'
import type { BusinessType } from '@/modules/business/api'

export function BusinessCategorySelect({
  value,
  onChange,
  className = 'sm:w-48',
}: {
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  const categories = useQuery({
    queryKey: ['platform', 'business-categories'],
    queryFn: () => getData<BusinessType[]>('/platform/business-categories'),
    staleTime: 60_000,
  })

  return (
    <Select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Filter by business category"
      className={className}
    >
      <option value="">All categories</option>
      {(categories.data ?? []).map((cat) => (
        <option key={cat.code} value={cat.code}>
          {cat.name}
        </option>
      ))}
    </Select>
  )
}
