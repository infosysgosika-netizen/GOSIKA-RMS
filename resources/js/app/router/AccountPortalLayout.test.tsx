// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth-store'
import type { AuthUser } from '@/types'
import { AccountPortalLayout } from './AccountPortalLayout'

vi.mock('@/components/layout/AppLayout', () => ({
  AppLayout: () => (
    <div data-testid="restaurant-layout">
      <Outlet />
    </div>
  ),
}))

vi.mock('@/components/layout/PlatformLayout', () => ({
  PlatformLayout: () => (
    <div data-testid="platform-layout">
      <Outlet />
    </div>
  ),
}))

const tenantUser: AuthUser = {
  id: 1,
  name: 'Restaurant Owner',
  email: 'owner@example.test',
  is_platform_admin: false,
  tenant_id: 2,
  branches: [],
  roles: ['owner'],
  permissions: ['*'],
  active_branch_id: null,
}

function renderAccountRoute(user: AuthUser) {
  useAuthStore.setState({ token: 'test-token', user })

  return render(
    <MemoryRouter initialEntries={['/account']}>
      <Routes>
        <Route path="/account" element={<AccountPortalLayout />}>
          <Route index element={<p>Profile &amp; security</p>} />
        </Route>
        <Route path="/app" element={<p>Dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AccountPortalLayout', () => {
  afterEach(() => {
    useAuthStore.setState({ token: null, user: null })
  })

  it('keeps restaurant users on the account page inside the restaurant portal', () => {
    renderAccountRoute(tenantUser)

    expect(screen.getByTestId('restaurant-layout')).toBeInTheDocument()
    expect(screen.getByText('Profile & security')).toBeInTheDocument()
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument()
  })

  it('opens the account page inside the platform portal for Super Admins', () => {
    renderAccountRoute({
      ...tenantUser,
      is_platform_admin: true,
      tenant_id: null,
    })

    expect(screen.getByTestId('platform-layout')).toBeInTheDocument()
    expect(screen.getByText('Profile & security')).toBeInTheDocument()
  })
})
