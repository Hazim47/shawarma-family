import type { Config } from 'tailwindcss';

// Colors are read from CSS variables so light/dark themes switch without duplicating classes.
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#FFC928', 50: '#FFF9E6', 100: '#FFF1C2', 400: '#FFD54F', 500: '#FFC928', 600: '#E0AD00' },
        ink: { DEFAULT: '#111111', 2: '#1A1A1A' },
        surface: v('surface'),
        'surface-2': v('surface-2'),
        page: v('page'),
        fg: v('fg'),
        'fg-muted': v('fg-muted'),
        line: v('line'),
      },
      fontFamily: {
        sans: ['var(--font-latin)', 'Inter', 'system-ui', 'sans-serif'],
        arabic: ['Cairo', 'Tajawal', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgb(0 0 0 / 0.06), 0 8px 24px -12px rgb(0 0 0 / 0.18)',
        glow: '0 10px 30px -10px rgb(255 201 40 / 0.6)',
      },
      borderRadius: { xl2: '1.25rem' },
    },
  },
  plugins: [],
};
export default config;
