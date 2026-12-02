import { Link, Outlet } from 'react-router-dom'
import { Maximize2, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Logo } from '@/components/brand/Logo'
import { useAuthStore } from '@/stores/auth-store'
import { useKitchenStore } from '@/modules/kitchen/store'

function Clock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <span className="font-mono text-sm tabular-nums text-white/70">
      {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
    </span>
  )
}

export function KitchenLayout() {
  const user = useAuthStore((s) => s.user)
  const soundEnabled = useKitchenStore((s) => s.soundEnabled)
  const toggleSound = useKitchenStore((s) => s.toggleSound)

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen()
    } else {
      document.documentElement.requestFullscreen?.()
    }
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-forest-950">
      <header className="flex h-16 shrink-0 items-center gap-4 border-b border-white/10 px-4 text-white sm:px-6">
        <Link to="/app" aria-label="Back to dashboard">
          <Logo variant="light" size="sm" />
        </Link>
        <div className="h-6 w-px bg-white/15" />
        <div>
          <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-lime">Kitchen Display</p>
          <p className="text-[10px] text-white/40">Live order tickets</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Clock />
          <button
            type="button"
            onClick={toggleSound}
            className="rounded-lg border border-white/15 p-2 text-white/70 transition-colors hover:bg-white/10"
            aria-label={soundEnabled ? 'Mute ticket sounds' : 'Enable ticket sounds'}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="rounded-lg border border-white/15 p-2 text-white/70 transition-colors hover:bg-white/10"
            aria-label="Toggle fullscreen"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
          <div className="ml-2 hidden text-right sm:block">
            <p className="text-xs font-semibold leading-tight">{user?.name}</p>
            <p className="text-[10px] leading-tight text-white/45">Kitchen staff</p>
          </div>
          <Link
            to="/app"
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/70 transition-colors hover:bg-white/10"
          >
            Exit
          </Link>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-hidden">
        <Outlet />
      </main>
    </div>
  )
}
