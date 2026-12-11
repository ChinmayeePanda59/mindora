/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        lavender: {
          50: '#F8F7FF',
          100: '#F1EEFF',
          200: '#E4DDFF',
          300: '#CFC2FF',
          400: '#B099FF',
          500: '#8F6DFF',
          600: '#774EF2',
          700: '#6438D9',
          800: '#532EB5',
          900: '#452894',
        },
        softblue: {
          50: '#F2F8FF',
          100: '#E5F0FF',
          200: '#CEE2FF',
          300: '#A9CBFF',
          400: '#7AACFF',
          500: '#4D8BFF',
          600: '#336CF5',
          700: '#2656D8',
        },
        surface: {
          canvas: '#FAF9FF',
          card: '#FFFFFF',
          tinted: '#F4F6FF',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px -8px rgba(100, 56, 217, 0.08), 0 2px 8px -2px rgba(77, 139, 255, 0.06)',
        card: '0 1px 3px rgba(15, 23, 42, 0.04), 0 6px 20px -6px rgba(119, 78, 242, 0.08)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.25rem',
      },
    },
  },
  plugins: [],
};
