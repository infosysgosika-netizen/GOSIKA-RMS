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
        // GOSIKA brand palette
        forest: {
          DEFAULT: '#173D32',
          50: '#EEF5F1',
          100: '#E8F2ED',
          200: '#CBDDD4',
          300: '#A3C2B4',
          400: '#6E9A87',
          500: '#477462',
          600: '#2F5748',
          700: '#22463A',
          800: '#1B3A30',
          900: '#102A24',
          950: '#0B1F1A',
        },
        accent: {
          DEFAULT: '#E87532',
          50: '#FDF2EA',
          100: '#FAE1D0',
          200: '#F4C2A1',
          300: '#ED9D6E',
          400: '#E87532',
          500: '#D95F1C',
          600: '#B94A11',
          700: '#963A0E',
          800: '#7A3010',
          900: '#632A10',
        },
        lime: {
          DEFAULT: '#5EFF00',
          soft: '#E8FFD6',
          dark: '#34A300',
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
        card: '0 1px 2px rgba(16, 42, 36, 0.04), 0 8px 24px -16px rgba(16, 42, 36, 0.18)',
        pop: '0 12px 40px -12px rgba(16, 42, 36, 0.28), 0 2px 8px rgba(16, 42, 36, 0.06)',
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
