/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        /* eBay-style light surface ramp (was dark "ink").
           950 = page background, 900 = card, 850 = input/panel, 700 = border. */
        ink: {
          950: '#FFFFFF',
          900: '#F7F8FA',
          850: '#F0F2F5',
          800: '#E8EAEE',
          700: '#D8DBE0',
          600: '#B7BCC5',
        },
        /* Slate text ramp inverted for light backgrounds:
           50 = darkest (headings) ... 600 = lightest (faint meta). */
        slate: {
          50: '#111827',
          100: '#1F2937',
          200: '#374151',
          300: '#4B5563',
          400: '#6B7280',
          500: '#9AA1AC',
          600: '#B9BEC7',
          700: '#C9CDD4',
          800: '#DDE0E5',
          900: '#EEF0F3',
          950: '#F7F8FA',
        },
        /* Report accent ramp */
        verdict: {
          authentic: '#10B981',
          suspicious: '#EF4444',
          review: '#F59E0B',
        },
        /* Primary brand: eBay Blue */
        brand: {
          DEFAULT: '#3665F3',
          soft: '#4C74F5',
          deep: '#2B50C4',
        },
        gold: {
          DEFAULT: '#D4AF37',
          soft: '#E7CB6B',
          deep: '#B8912A',
        },
      },
      animation: {
        'scan-line': 'scanline 1.6s ease-in-out infinite',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
        'fade-up': 'fadeUp 0.5s cubic-bezier(0.22, 1, 0.36, 1) both',
        'spin-slow': 'spin 1.2s linear infinite',
        'slide-up': 'slideUp 0.3s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
      keyframes: {
        scanline: {
          '0%, 100%': { top: '8%' },
          '50%': { top: '88%' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.45' },
        },
        fadeUp: {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        slideUp: {
          from: { opacity: '0', transform: 'translateY(24px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
      },
      boxShadow: {
        glow: '0 0 40px -8px rgba(54, 101, 243, 0.35)',
        'gold-glow': '0 0 40px -8px rgba(212, 175, 55, 0.3)',
        card: '0 8px 28px -12px rgba(15, 23, 42, 0.14)',
      },
    },
  },
  plugins: [],
};
