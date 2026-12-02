import { useState } from 'react'
import { cn, initials, initialsColor } from '@/lib/utils'

const SIZES = {
  sm: 'h-9 w-9 rounded-lg text-[11px]',
  md: 'h-11 w-11 rounded-lg text-xs',
  lg: 'h-14 w-14 rounded-xl text-sm',
} as const

export function CategoryThumb({
  name,
  src,
  size = 'md',
  className,
}: {
  name: string
  src?: string | null
  size?: keyof typeof SIZES
  className?: string
}) {
  const [failed, setFailed] = useState(false)

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setFailed(true)}
        className={cn('shrink-0 border border-line/70 object-cover', SIZES[size], className)}
      />
    )
  }

  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-semibold text-white ring-1 ring-inset ring-black/5',
        SIZES[size],
        className,
      )}
      style={{ backgroundColor: initialsColor(name || '?') }}
    >
      {initials(name).slice(0, 2)}
    </span>
  )
}
