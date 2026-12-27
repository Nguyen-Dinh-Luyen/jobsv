/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Màu chủ đạo duy nhất: xanh dương #2563EB (primary-600)
        primary: {
          50:  '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
          950: '#172554',
        },
      },
      boxShadow: {
        'soft': '0 1px 2px rgba(15,23,42,0.04), 0 1px 3px rgba(15,23,42,0.06)',
        'soft-md': '0 4px 12px -2px rgba(15,23,42,0.08), 0 2px 4px -2px rgba(15,23,42,0.04)',
        'soft-lg': '0 16px 40px -12px rgba(15,23,42,0.18)',
      },
      animation: {
        'fade-in': 'fadeIn 0.15s ease-out',
        'toast-in': 'toastIn 0.2s ease-out',
        'fade-up': 'fadeUp 0.4s ease-out both',
        'float': 'float 7s ease-in-out infinite',
        'grow': 'grow 0.9s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
      keyframes: {
        // Dùng thuộc tính translate để không đè lên transform khi rê chuột
        fadeUp: {
          from: { opacity: '0', translate: '0 12px' },
          to:   { opacity: '1', translate: '0 0' },
        },
        float: {
          '0%, 100%': { translate: '0 0' },
          '50%':      { translate: '0 -14px' },
        },
        grow: {
          from: { transform: 'scaleX(0)' },
          to:   { transform: 'scaleX(1)' },
        },
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(-4px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        toastIn: {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
}
