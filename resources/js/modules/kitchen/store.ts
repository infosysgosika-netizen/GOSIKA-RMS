import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface KitchenState {
  soundEnabled: boolean
  station: string
  toggleSound: () => void
  setStation: (station: string) => void
}

export const useKitchenStore = create<KitchenState>()(
  persist(
    (set) => ({
      soundEnabled: true,
      station: 'all',
      toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
      setStation: (station) => set({ station }),
    }),
    { name: 'gosika-kitchen-preferences' },
  ),
)
