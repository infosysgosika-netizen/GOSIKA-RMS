import { Link } from 'react-router-dom'
import { Compass, Home, LifeBuoy } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-6 text-center">
      <Logo size="lg" />
      <p className="mt-10 text-[11px] font-bold uppercase tracking-[0.2em] text-accent">Error 404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">This page left the floor</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
        The screen you're looking for doesn't exist, was moved, or you don't have access to it.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link to="/login" className={cn(buttonVariants({ variant: 'primary' }), 'inline-flex items-center gap-2')}>
          <Home className="h-4 w-4" /> Back to sign in
        </Link>
        <a href="mailto:support@gosika.com" className={cn(buttonVariants({ variant: 'secondary' }), 'inline-flex items-center gap-2')}>
          <LifeBuoy className="h-4 w-4" /> Contact support
        </a>
      </div>
      <p className="mt-10 inline-flex items-center gap-1.5 text-[11px] text-muted">
        <Compass className="h-3.5 w-3.5" /> GOSIKA RMS · Restaurant Management System
      </p>
    </div>
  )
}
