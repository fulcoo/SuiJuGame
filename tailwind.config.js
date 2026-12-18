/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        felt: {
          900: '#0b291d',
          800: '#103828',
          700: '#164935',
          600: '#1f5e45'
        },
        champagne: {
          100: '#faf4e6',
          200: '#f2e4c4',
          300: '#e2c98d',
          400: '#d0ae63',
          500: '#b89242'
        }
      },
      boxShadow: {
        card: '0 4px 12px -2px rgba(0, 0, 0, 0.25), 0 1px 3px rgba(0,0,0,0.12)',
        felt: 'inset 0 0 80px rgba(0, 0, 0, 0.45)'
      }
    }
  },
  plugins: []
};
