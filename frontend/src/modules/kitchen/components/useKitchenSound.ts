import { useCallback, useEffect, useRef } from 'react'
import { useKitchenStore } from '@/modules/kitchen/store'
import type { KitchenTicket } from '@/modules/kitchen/types'

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext }

function createAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AudioCtor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext
  if (!AudioCtor) return null
  try {
    return new AudioCtor()
  } catch {
    return null
  }
}

/**
 * Plays a short two-tone chime whenever a ticket id appears that was not present
 * on the previous poll. Audio is unlocked on the first user interaction, as
 * required by browser autoplay policies.
 */
export function useKitchenSound(tickets: KitchenTicket[] | undefined) {
  const soundEnabled = useKitchenStore((s) => s.soundEnabled)
  const seenIds = useRef<Set<number> | null>(null)
  const contextRef = useRef<AudioContext | null>(null)

  const ensureContext = useCallback(() => {
    if (!contextRef.current) contextRef.current = createAudioContext()
    const context = contextRef.current
    if (context && context.state === 'suspended') {
      void context.resume().catch(() => undefined)
    }
    return context
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const unlock = () => {
      ensureContext()
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [ensureContext])

  useEffect(() => {
    return () => {
      if (contextRef.current && contextRef.current.state !== 'closed') {
        void contextRef.current.close().catch(() => undefined)
      }
      contextRef.current = null
    }
  }, [])

  const playChime = useCallback(() => {
    if (!soundEnabled) return
    const context = ensureContext()
    if (!context || context.state === 'closed') return

    const start = context.currentTime
    const tones = [
      { frequency: 880, offset: 0 },
      { frequency: 1318.5, offset: 0.16 },
    ]

    tones.forEach(({ frequency, offset }) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0, start + offset)
      gain.gain.linearRampToValueAtTime(0.16, start + offset + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.18)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(start + offset)
      oscillator.stop(start + offset + 0.2)
    })
  }, [ensureContext, soundEnabled])

  useEffect(() => {
    if (!tickets) return
    const ids = new Set(tickets.map((ticket) => ticket.id))
    if (seenIds.current) {
      const hasNewTicket = tickets.some(
        (ticket) =>
          !seenIds.current?.has(ticket.id) &&
          (ticket.status === 'pending' || ticket.status === 'confirmed'),
      )
      if (hasNewTicket) playChime()
    }
    seenIds.current = ids
  }, [tickets, playChime])
}
