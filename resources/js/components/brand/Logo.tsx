import { cn } from '@/lib/utils'
import { useQuery } from '@tanstack/react-query'
import { getData } from '@/lib/api/client'

const DEFAULT_LOGO_URL = '/images/gosika-logo.png'

interface PublicBranding {
  logo_url: string | null
}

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
  const { data: branding } = useQuery({
    queryKey: ['public', 'branding'],
    queryFn: () => getData<PublicBranding>('/public/branding'),
  })

  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <img
        className={cn('shrink-0 object-contain', markSize)}
        src={branding?.logo_url || DEFAULT_LOGO_URL}
        alt="GOSIKA logo"
      />
      {variant !== 'mark' ? (
        <span className="flex flex-col leading-none">
          <span className={cn('font-bold tracking-[-0.02em]', textSize, isLight ? 'text-white' : 'text-forest')}>
            GOSIKA<span className={cn('ml-1 align-middle text-[9px] font-bold tracking-[0.14em]', isLight ? 'text-blue-400' : 'text-blue-600')}>OS</span>
          </span>
          {showTagline ? (
            <span className={cn('mt-0.5 text-[9px] font-medium uppercase tracking-[0.18em]', isLight ? 'text-white/50' : 'text-muted')}>
              Business OS
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  )
}
