import { cn } from '@/lib/utils'

type BadgeVariant =
  | 'neutral'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'forest'
  | 'accent'
  | 'outline'
  | 'lime'
  | 'soft'

const VARIANTS: Record<BadgeVariant, string> = {
  neutral: 'bg-[#F1F3F1] text-[#5B665F] ring-[#E1E6E2]',
  success: 'bg-[#E7F5EC] text-[#177245] ring-[#C7E9D3]',
  warning: 'bg-[#FCF3E3] text-[#966213] ring-[#F0DCB8]',
  danger: 'bg-[#FBEAE8] text-[#B03A2E] ring-[#EFC9C4]',
  info: 'bg-[#EAF1FB] text-[#2563EB] ring-[#CFE0F7]',
  forest: 'bg-soft text-forest ring-[#D3E7DC]',
  accent: 'bg-accent-50 text-accent-600 ring-[#F6D8C4]',
  outline: 'bg-transparent text-muted ring-line',
  lime: 'bg-lime-soft text-[#2C7A00] ring-[#C9F0AE]',
  soft: 'bg-soft text-forest ring-[#D3E7DC]',
}

export function Badge({
  variant = 'neutral',
  className,
  dot,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant; dot?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" /> : null}
      {children}
    </span>
  )
}

export type { BadgeVariant }
