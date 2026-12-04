// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { ThemeLayout } from '@/components/layout/ThemeLayout'
import { useUiStore } from '@/stores/ui-store'

describe('ThemeLayout', () => {
  afterEach(() => {
    useUiStore.setState({ theme: 'light' })
    document.documentElement.classList.remove('dark')
    document.documentElement.style.colorScheme = ''
  })

  it('applies the selected theme to the document and removes it when leaving the authenticated shell', () => {
    useUiStore.setState({ theme: 'dark' })

    const { unmount } = render(
      <MemoryRouter>
        <Routes>
          <Route element={<ThemeLayout />}>
            <Route index element={<p>Dashboard</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('Dashboard')).toBeInTheDocument()
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')

    unmount()

    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
  })
})
