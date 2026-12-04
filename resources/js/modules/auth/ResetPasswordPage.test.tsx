// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authApi } from '@/modules/auth/api'
import ResetPasswordPage from './pages/ResetPasswordPage'

vi.mock('@/modules/auth/api', () => ({
  authApi: {
    resetPassword: vi.fn(),
  },
}))

vi.mock('@/components/brand/Logo', () => ({
  Logo: () => null,
}))

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    vi.mocked(authApi.resetPassword).mockReset()
  })

  it('submits the token and email from the legacy reset URL', async () => {
    vi.mocked(authApi.resetPassword).mockResolvedValue({ message: 'Your password has been set successfully.' })
    const user = userEvent.setup()

    render(
      <MemoryRouter initialEntries={['/password/reset/reset-token?email=owner%40example.com']}>
        <Routes>
          <Route path="/password/reset/:token" element={<ResetPasswordPage />} />
        </Routes>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/^new password/i), 'NewPassword123!')
    await user.type(screen.getByLabelText(/^confirm password/i), 'NewPassword123!')
    await user.click(screen.getByRole('button', { name: /update password/i }))

    await waitFor(() => {
      expect(authApi.resetPassword).toHaveBeenCalledWith({
        token: 'reset-token',
        email: 'owner@example.com',
        password: 'NewPassword123!',
        password_confirmation: 'NewPassword123!',
      })
      expect(screen.getByText('Password updated')).toBeInTheDocument()
    })
  })

  it('submits the token and email from the branded reset-email URL', async () => {
    vi.mocked(authApi.resetPassword).mockResolvedValue({ message: 'Your password has been set successfully.' })
    const user = userEvent.setup()

    render(
      <MemoryRouter initialEntries={['/reset-password?token=mail-token&email=owner%40example.com']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Routes>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/^new password/i), 'NewPassword123!')
    await user.type(screen.getByLabelText(/^confirm password/i), 'NewPassword123!')
    await user.click(screen.getByRole('button', { name: /update password/i }))

    await waitFor(() => {
      expect(authApi.resetPassword).toHaveBeenCalledWith({
        token: 'mail-token',
        email: 'owner@example.com',
        password: 'NewPassword123!',
        password_confirmation: 'NewPassword123!',
      })
    })
  })

  it('rejects mismatched confirmation without calling the API', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter initialEntries={['/password/reset/reset-token?email=owner%40example.com']}>
        <Routes>
          <Route path="/password/reset/:token" element={<ResetPasswordPage />} />
        </Routes>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/^new password/i), 'NewPassword123!')
    await user.type(screen.getByLabelText(/^confirm password/i), 'DifferentPassword123!')
    await user.click(screen.getByRole('button', { name: /update password/i }))

    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument()
    expect(authApi.resetPassword).not.toHaveBeenCalled()
  })
})
