// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import LoginPage from './pages/LoginPage'

describe('LoginPage', () => {
  it('validates required credentials and populates demo account email on click', async () => {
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

    await user.click(screen.getByRole('button', { name: /super admin/i }))
    expect((screen.getByLabelText(/email/i) as HTMLInputElement).value).toBe('admin@gosika.test')
  })
})
