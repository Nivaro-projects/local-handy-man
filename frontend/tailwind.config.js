/** @type {import('tailwindcss').Config} */
export default {
  content: {
    relative: true,
    files: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  },
  theme: {
    extend: {
      colors: {
        // Nivaro Apple HIG Semantic Tokens (Light / Dark via CSS variables in src/index.css)
        canvas: 'var(--color-canvas)',
        surface: {
          DEFAULT: 'var(--color-surface)',
          elevated: 'var(--color-surface-elevated)',
          subtle: 'var(--color-surface-subtle)',
        },
        ink: {
          DEFAULT: 'var(--color-ink)',
          secondary: 'var(--color-ink-secondary)',
          tertiary: 'var(--color-ink-tertiary)',
          muted: 'var(--color-ink-muted)',
        },
        cta: {
          DEFAULT: 'var(--color-cta)',
          hover: 'var(--color-cta-hover)',
          active: 'var(--color-cta-active)',
        },
        brand: 'rgb(var(--brand-rgb) / <alpha-value>)',
        primary: {
          DEFAULT: 'var(--color-primary)',
          hover: 'var(--color-primary-hover)',
        },
        'on-primary': 'var(--color-on-primary)',
        band: 'var(--color-band)',
        link: 'var(--color-link)',
        hairline: 'var(--color-hairline)',
        status: {
          success: 'var(--color-green)',
          'success-text': 'var(--color-green-text)',
          warning: 'var(--color-warning)',
          'warning-text': 'var(--color-warning-text)',
          error: 'var(--color-red)',
          'error-text': 'var(--color-red-text)',
          'success-soft': 'var(--color-green-soft)',
          'warning-soft': 'var(--color-warning-soft)',
          'error-soft': 'var(--color-red-soft)',
          danger: 'var(--color-danger)',
          'danger-hover': 'var(--color-danger-hover)',
        },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"SF Pro Text"', '"Helvetica Neue"', 'Arial', 'sans-serif'],
      },
      borderRadius: {
        card: '14px',
      },
      boxShadow: {
        subtle: '0 1px 3px 0 rgba(29, 29, 31, 0.06), 0 1px 2px -1px rgba(29, 29, 31, 0.04)',
        hover: '0 8px 24px -4px rgba(29, 29, 31, 0.08), 0 2px 6px -1px rgba(29, 29, 31, 0.04)',
      },
      transitionDuration: {
        fast: '150ms',
        normal: '200ms',
        slow: '300ms',
      },
      transitionTimingFunction: {
        standard: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  darkMode: 'class',
  plugins: [],
}
