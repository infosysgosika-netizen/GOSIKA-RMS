import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, formatDistanceToNow, isToday, isYesterday, parseISO } from 'date-fns'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  NPR: 'Rs.',
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED',
}

export function formatCurrency(
  amount: number | string | null | undefined,
  currency = 'NPR',
  options: { compact?: boolean; decimals?: number } = {},
): string {
  const value = Number(amount ?? 0)
  const symbol = CURRENCY_SYMBOLS[currency] ?? currency
  if (options.compact && Math.abs(value) >= 1000) {
    return `${symbol} ${new Intl.NumberFormat('en-US', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value)}`
  }
  return `${symbol} ${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: options.decimals ?? 2,
    maximumFractionDigits: options.decimals ?? 2,
  }).format(Number.isFinite(value) ? value : 0)}`
}

export function formatNumber(value: number | string | null | undefined): string {
  return new Intl.NumberFormat('en-US').format(Number(value ?? 0))
}

export function formatPercent(value: number | string | null | undefined, decimals = 1): string {
  const n = Number(value ?? 0)
  return `${n > 0 ? '+' : ''}${n.toFixed(decimals)}%`
}

export function formatDate(value: string | Date | null | undefined, pattern = 'dd MMM yyyy'): string {
  if (!value) return '—'
  const date = typeof value === 'string' ? parseISO(value) : value
  if (Number.isNaN(date.getTime())) return '—'
  return format(date, pattern)
}

export function formatDateTime(value: string | Date | null | undefined): string {
  return formatDate(value, 'dd MMM yyyy, hh:mm a')
}

export function formatTime(value: string | Date | null | undefined): string {
  return formatDate(value, 'hh:mm a')
}

export function timeAgo(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const date = typeof value === 'string' ? parseISO(value) : value
  if (Number.isNaN(date.getTime())) return '—'
  return formatDistanceToNow(date, { addSuffix: true })
}

export function friendlyDate(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const date = typeof value === 'string' ? parseISO(value) : value
  if (isToday(date)) return `Today, ${format(date, 'hh:mm a')}`
  if (isYesterday(date)) return `Yesterday, ${format(date, 'hh:mm a')}`
  return formatDateTime(date)
}

export function initials(name: string | null | undefined): string {
  if (!name) return '?'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

export function titleCase(value: string | null | undefined): string {
  if (!value) return ''
  return value
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function truncate(value: string, length = 48): string {
  return value.length > length ? `${value.slice(0, length)}…` : value
}

export function debounce<T extends (...args: never[]) => void>(fn: T, delay = 350) {
  let timer: ReturnType<typeof setTimeout>
  return (...args: Parameters<T>) => {
    clearTimeout(timer)
    timer = setTimeout(() => fn(...args), delay)
  }
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function dateRangeFor(
  preset: 'today' | 'yesterday' | 'week' | 'month' | 'year',
): { from: string; to: string } {
  const now = new Date()
  switch (preset) {
    case 'yesterday': {
      const y = new Date(now)
      y.setDate(now.getDate() - 1)
      return { from: format(y, 'yyyy-MM-dd'), to: format(y, 'yyyy-MM-dd') }
    }
    case 'week': {
      const start = new Date(now)
      start.setDate(now.getDate() - now.getDay() + 1)
      return { from: format(start, 'yyyy-MM-dd'), to: format(now, 'yyyy-MM-dd') }
    }
    case 'month': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1)
      return { from: format(start, 'yyyy-MM-dd'), to: format(now, 'yyyy-MM-dd') }
    }
    case 'year': {
      const start = new Date(now.getFullYear(), 0, 1)
      return { from: format(start, 'yyyy-MM-dd'), to: format(now, 'yyyy-MM-dd') }
    }
    default:
      return { from: format(now, 'yyyy-MM-dd'), to: format(now, 'yyyy-MM-dd') }
  }
}

/** Extracts a readable message from an unknown thrown value. */
export function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object') {
    const anyError = error as Record<string, unknown>
    if (typeof anyError.message === 'string' && anyError.message) return anyError.message
  }
  return 'Something went wrong. Please try again.'
}

export function qs(params: Record<string, unknown>): string {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    if (Array.isArray(value)) {
      value.forEach((v) => search.append(`${key}[]`, String(v)))
      return
    }
    search.set(key, String(value))
  })
  const s = search.toString()
  return s ? `?${s}` : ''
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function initialsColor(seed: string): string {
  const palette = ['#C91D24', '#F97316', '#2563EB', '#7C3AED', '#B7791F', '#177245', '#C0392B']
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) hash = seed.charCodeAt(i) + ((hash << 5) - hash)
  return palette[Math.abs(hash) % palette.length]
}
