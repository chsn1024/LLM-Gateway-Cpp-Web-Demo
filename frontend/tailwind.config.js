/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Microsoft YaHei', 'sans-serif'],
      },
      colors: {
        console: {
          bg: '#080B12',
          panel: '#101624',
          panel2: '#141B2D',
          line: '#263249',
        },
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(56,189,248,.18), 0 24px 80px rgba(2,8,23,.55)',
      },
    },
  },
  plugins: [],
};
