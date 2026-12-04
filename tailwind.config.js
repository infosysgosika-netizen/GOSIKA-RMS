/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './resources/views/**/*.blade.php',
    './resources/js/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // GOSIKA red, orange, and gold brand palette
        forest: {
          DEFAULT: '#C91D24',
          50: '#FFF1EE',
          100: '#FFE5DC',
          200: '#FFC6AD',
          300: '#FFA477',
          400: '#F87535',
          500: '#E94B25',
          600: '#D83220',
          700: '#B8241C',
          800: '#951D1B',
          900: '#751A1B',
          950: '#4A1115',
        },
        accent: {
          DEFAULT: '#F97316',
          50: '#FFF7ED',
          100: '#FFEDD5',
          200: '#FED7AA',
          300: '#FDBA74',
          400: '#FB923C',
          500: '#F97316',
          600: '#EA580C',
          700: '#C2410C',
          800: '#9A3412',
          900: '#7C2D12',
        },
        lime: {
          DEFAULT: '#FFD21A',
          soft: '#FFF4C2',
          dark: '#A16207',
        },
        canvas: 'rgb(var(--rms-canvas) / <alpha-value>)',
        surface: 'rgb(var(--rms-surface) / <alpha-value>)',
        ink: 'rgb(var(--rms-ink) / <alpha-value>)',
        muted: 'rgb(var(--rms-muted) / <alpha-value>)',
        line: 'rgb(var(--rms-line) / <alpha-value>)',
        soft: 'rgb(var(--rms-soft) / <alpha-value>)',
        danger: 'rgb(var(--rms-danger) / <alpha-value>)',
        warning: 'rgb(var(--rms-warning) / <alpha-value>)',
        success: 'rgb(var(--rms-success) / <alpha-value>)',
        info: 'rgb(var(--rms-info) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '0.9rem' }],
      },
      boxShadow: {
        card: '0 1px 2px rgba(74, 17, 21, 0.04), 0 8px 24px -16px rgba(74, 17, 21, 0.16)',
        pop: '0 12px 40px -12px rgba(74, 17, 21, 0.24), 0 2px 8px rgba(74, 17, 21, 0.06)',
        inset: 'inset 0 1px 0 rgba(255,255,255,0.06)',
      },
      borderRadius: {
        xl: '0.75rem',
        '2xl': '1rem',
        '3xl': '1.25rem',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in-right': {
          from: { opacity: '0', transform: 'translateX(16px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.55' },
        },
      },
      animation: {
        'fade-in': 'fade-in 160ms ease-out',
        'slide-up': 'slide-up 200ms ease-out',
        'slide-in-right': 'slide-in-right 200ms ease-out',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
