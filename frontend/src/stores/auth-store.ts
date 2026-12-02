import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AuthUser } from '@/types'

interface AuthState {
  token: string | null
  user: AuthUser | null
  activeBranchId: number | null
  setAuth: (token: string, user: AuthUser) => void
  setUser: (user: AuthUser) => void
  setActiveBranch: (branchId: number | null) => void
  logout: () => void
  hasPermission: (permission: string | string[]) => boolean
  hasRole: (role: string | string[]) => boolean
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      activeBranchId: null,
      setAuth: (token, user) =>
        set({
          token,
          user,
          activeBranchId:
            user.active_branch_id ?? get().activeBranchId ?? user.branches?.[0]?.id ?? null,
        }),
      setUser: (user) =>
        set((state) => ({
          user,
          activeBranchId:
            state.activeBranchId && user.branches.some((b) => b.id === state.activeBranchId)
              ? state.activeBranchId
              : (user.active_branch_id ?? user.branches?.[0]?.id ?? null),
        })),
      setActiveBranch: (activeBranchId) => set({ activeBranchId }),
      logout: () => {
        set({ token: null, user: null, activeBranchId: null })
        try {
          localStorage.removeItem('gosika-rms-auth')
        } catch {
          /* noop */
        }
      },
      hasPermission: (permission) => {
        const { user } = get()
        if (!user) return false
        if (user.is_platform_admin) return true
        if (user.permissions?.includes('*')) return true
        const required = Array.isArray(permission) ? permission : [permission]
        return required.some((p) => user.permissions?.includes(p))
      },
      hasRole: (role) => {
        const { user } = get()
        if (!user) return false
        const required = Array.isArray(role) ? role : [role]
        return required.some((r) => user.roles?.includes(r))
      },
    }),
    {
      name: 'gosika-rms-auth',
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        activeBranchId: state.activeBranchId,
      }),
    },
  ),
)
