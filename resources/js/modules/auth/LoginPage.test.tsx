// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import LoginPage from './pages/LoginPage'

describe('LoginPage', () => {
  it('validates required credentials and does not expose demo accounts', async () => {
    const client = new QueryClient()
    const user = userEvent.setup()

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const submit = screen.getByRole('button', { name: /sign in/i })
    await user.click(submit)

    await waitFor(() => {
      expect(screen.getByText(/email is required/i)).toBeInTheDocument()
      expect(screen.getByText(/password is required/i)).toBeInTheDocument()
    })

    expect(screen.queryByText(/demo accounts/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Password123!')).not.toBeInTheDocument()
    expect((screen.getByLabelText(/email/i) as HTMLInputElement).value).toBe('')
  })
})
