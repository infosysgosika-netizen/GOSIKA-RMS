import { cn } from '@/lib/utils'

export function Logo({
  variant = 'default',
  size = 'md',
  showTagline = false,
  className,
}: {
  variant?: 'default' | 'light' | 'mark'
  size?: 'sm' | 'md' | 'lg'
  showTagline?: boolean
  className?: string
}) {
  const markSize = { sm: 'h-8 w-8', md: 'h-9 w-9', lg: 'h-11 w-11' }[size]
  const textSize = { sm: 'text-[15px]', md: 'text-[17px]', lg: 'text-xl' }[size]
  const isLight = variant === 'light'

  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <svg className={cn('shrink-0', markSize)} viewBox="0 0 40 40" fill="none" aria-hidden>
        <rect width="40" height="40" rx="11" fill={isLight ? '#F7F7F3' : '#173D32'} />
        <path
          d="M27 14.6A9.5 9.5 0 1 0 29.5 23H21"
          stroke={isLight ? '#173D32' : '#E8F2ED'}
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="30.5" cy="11" r="2.6" fill="#E87532" />
      </svg>
      {variant !== 'mark' ? (
        <span className="flex flex-col leading-none">
          <span className={cn('font-bold tracking-[-0.02em]', textSize, isLight ? 'text-white' : 'text-forest')}>
            GOSIKA<span className={cn('ml-1 align-middle text-[9px] font-bold tracking-[0.14em]', isLight ? 'text-lime' : 'text-accent')}>RMS</span>
          </span>
          {showTagline ? (
            <span className={cn('mt-0.5 text-[9px] font-medium uppercase tracking-[0.18em]', isLight ? 'text-white/50' : 'text-muted')}>
              Restaurant OS
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  )
}
