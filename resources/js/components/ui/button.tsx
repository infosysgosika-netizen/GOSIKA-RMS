import { forwardRef } from 'react'
import { Loader2 } from 'lucide-react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors transition-shadow disabled:pointer-events-none disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/35 focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
  {
    variants: {
      variant: {
        primary: 'bg-forest text-white shadow-sm hover:bg-forest-800 active:bg-forest-900',
        secondary: 'border border-line bg-surface text-ink shadow-sm hover:bg-canvas',
        accent: 'bg-accent text-white shadow-sm hover:bg-accent-600',
        soft: 'bg-soft text-forest hover:bg-forest-100',
        ghost: 'text-ink hover:bg-soft/80',
        danger: 'bg-danger text-white shadow-sm hover:bg-red-800',
        'danger-soft': 'bg-red-50 text-danger hover:bg-red-100',
        outline: 'border border-forest/25 bg-transparent text-forest hover:bg-soft',
        link: 'h-auto p-0 text-forest underline-offset-4 hover:underline',
        dark: 'bg-forest-900 text-white hover:bg-forest-950',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-10 px-4 text-sm',
        lg: 'h-11 px-5 text-[15px]',
        icon: 'h-9 w-9',
        'icon-sm': 'h-7 w-7',
        'icon-lg': 'h-11 w-11',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  ),
)
Button.displayName = 'Button'
