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
        // Tên màu kiểu shadcn mà các file biểu đồ evilcharts sử dụng
        background: '#ffffff',
        foreground: '#0f172a',
        muted: { DEFAULT: '#f1f5f9', foreground: '#64748b' },
        border: '#e2e8f0',
        // Màu chủ đạo đọc từ biến CSS (khai báo trong index.css) để đổi được theo giao diện
        primary: {
          50: 'rgb(var(--p-50) / <alpha-value>)',
          100: 'rgb(var(--p-100) / <alpha-value>)',
          200: 'rgb(var(--p-200) / <alpha-value>)',
          300: 'rgb(var(--p-300) / <alpha-value>)',
          400: 'rgb(var(--p-400) / <alpha-value>)',
          500: 'rgb(var(--p-500) / <alpha-value>)',
          600: 'rgb(var(--p-600) / <alpha-value>)',
          700: 'rgb(var(--p-700) / <alpha-value>)',
          800: 'rgb(var(--p-800) / <alpha-value>)',
          900: 'rgb(var(--p-900) / <alpha-value>)',
          950: 'rgb(var(--p-950) / <alpha-value>)',
        },
      },
      boxShadow: {
        'soft': '0 1px 2px rgba(15,23,42,0.04), 0 1px 3px rgba(15,23,42,0.06)',
        'soft-md': '0 4px 12px -2px rgba(15,23,42,0.08), 0 2px 4px -2px rgba(15,23,42,0.04)',
        'soft-lg': '0 16px 40px -12px rgba(15,23,42,0.18)',
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      animation: {
        'fade-in': 'fadeIn 0.15s ease-out',
        'toast-in': 'toastIn 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
        'toast-out': 'toastOut 0.2s ease-in forwards',
        'dialog-in': 'dialogIn 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
        'dialog-out': 'dialogOut 0.2s ease-in forwards',
        'sheet-in': 'sheetIn 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
        'sheet-out': 'sheetOut 0.2s ease-in forwards',
        'overlay-in': 'overlayIn 0.2s ease-out',
        'overlay-out': 'overlayOut 0.2s ease-in forwards',
        'fade-up': 'fadeUp 0.4s ease-out both',
        'page-in': 'fadeUp 0.4s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'float': 'float 7s ease-in-out infinite',
        'gradient': 'gradient 12s ease infinite',
        'glow': 'glow 2.4s ease-in-out infinite',
        'flicker': 'flicker 0.9s ease-in-out infinite',
        'grow': 'grow 0.9s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
      keyframes: {
        flicker: {
          '0%, 100%': { transform: 'scale(1) rotate(-4deg)' },
          '35%':      { transform: 'scale(1.18, 1.28) rotate(3deg)' },
          '70%':      { transform: 'scale(0.95, 1.08) rotate(-2deg)' },
        },
        // Dùng thuộc tính translate để không đè lên transform khi rê chuột
        fadeUp: {
          from: { opacity: '0', translate: '0 12px' },
          to:   { opacity: '1', translate: '0 0' },
        },
        gradient: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%':      { backgroundPosition: '100% 50%' },
        },
        glow: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(251,191,36,0.55)' },
          '50%':      { boxShadow: '0 0 0 9px rgba(251,191,36,0)' },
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
          from: { opacity: '0', translate: '24px 0' },
          to:   { opacity: '1', translate: '0 0' },
        },
        toastOut: {
          to: { opacity: '0', translate: '24px 0' },
        },
        dialogIn: {
          from: { opacity: '0', translate: '0 12px', scale: '0.96' },
          to:   { opacity: '1', translate: '0 0', scale: '1' },
        },
        dialogOut: {
          to: { opacity: '0', translate: '0 12px', scale: '0.96' },
        },
        sheetIn: {
          from: { opacity: '0', translate: '0 48px' },
          to:   { opacity: '1', translate: '0 0' },
        },
        sheetOut: {
          to: { opacity: '0', translate: '0 48px' },
        },
        overlayIn: {
          from: { opacity: '0' },
          to:   { opacity: '1' },
        },
        overlayOut: {
          to: { opacity: '0' },
        },
      },
    },
  },
  plugins: [],
}
