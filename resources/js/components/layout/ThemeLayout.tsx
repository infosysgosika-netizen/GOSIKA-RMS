import { useLayoutEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { useUiStore } from '@/stores/ui-store'

export function ThemeLayout() {
  const theme = useUiStore((state) => state.theme)

  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    root.style.colorScheme = theme

    return () => {
      root.classList.remove('dark')
      root.style.colorScheme = 'light'
    }
  }, [theme])

  return <Outlet />
}
