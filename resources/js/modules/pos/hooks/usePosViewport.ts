import { useEffect, useState } from 'react'

export type PosLayoutMode =
  | 'mobile-portrait'
  | 'mobile-landscape'
  | 'tablet-portrait'
  | 'tablet-landscape'
  | 'desktop'

export interface PosViewport {
  width: number
  height: number
  mode: PosLayoutMode
  isLandscape: boolean
  isCompactLandscape: boolean
  isSmallPhone: boolean
  showPersistentCart: boolean
  showCategorySidebar: boolean
}

export function classifyPosViewport(width: number, height: number): PosViewport {
  const isLandscape = width > height
  const isSmallPhone = width <= 360

  let mode: PosLayoutMode
  if (width >= 1200 && height > 520) {
    mode = 'desktop'
  } else if (isLandscape && (width < 1024 && height <= 540 || width < 768)) {
    mode = 'mobile-landscape'
  } else if (width >= 768 && width < 1024 && !isLandscape) {
    mode = 'tablet-portrait'
  } else if (width >= 768 && width < 1200) {
    mode = 'tablet-landscape'
  } else if (width >= 1200) {
    mode = 'desktop'
  } else {
    mode = 'mobile-portrait'
  }

  const isCompactLandscape = isLandscape && (height <= 540 || width < 900)
  const showPersistentCart =
    mode === 'desktop' ||
    mode === 'tablet-landscape' ||
    (mode === 'mobile-landscape' && width >= 600)
  const showCategorySidebar =
    mode === 'desktop' ||
    mode === 'tablet-landscape' ||
    (mode === 'mobile-landscape' && width >= 600)

  return {
    width,
    height,
    mode,
    isLandscape,
    isCompactLandscape,
    isSmallPhone,
    showPersistentCart,
    showCategorySidebar,
  }
}

function readViewport(): PosViewport {
  if (typeof window === 'undefined') {
    return classifyPosViewport(1280, 800)
  }
  return classifyPosViewport(window.innerWidth, window.innerHeight)
}

export function usePosViewport(): PosViewport {
  const [viewport, setViewport] = useState<PosViewport>(readViewport)

  useEffect(() => {
    let rafId = 0
    const sync = () => {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        const next = readViewport()
        setViewport((prev) =>
          prev.width === next.width &&
          prev.height === next.height &&
          prev.mode === next.mode
            ? prev
            : next,
        )
      })
    }

    sync()
    window.addEventListener('resize', sync)
    window.addEventListener('orientationchange', sync)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', sync)
      window.removeEventListener('orientationchange', sync)
    }
  }, [])

  return viewport
}
