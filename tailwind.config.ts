import type { Config } from 'tailwindcss'

const config: Config = {
  darkMode: ["class"],
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        // Primary - Royal Blue Family (Design System)
        'royal-blue': {
          DEFAULT: '#00296b',
          50: '#f0f6ff',
          100: '#dbeafe',
          200: '#bdd7fd',
          300: '#8db8fa',
          400: '#5a96f7',
          500: '#00509d', // Polynesian Blue
          600: '#003f88', // Marian Blue
          700: '#00296b', // Royal Blue Traditional
          800: '#001f5a',
          900: '#001546',
          950: '#000b2e',
        },
        primary: {
          DEFAULT: "#00509d", // Polynesian Blue
          50: "#f0f6ff",
          100: "#dbeafe",
          200: "#bdd7fd",
          300: "#8db8fa",
          400: "#5a96f7",
          500: "#00509d",
          600: "#003f88",
          700: "#00296b",
          800: "#001f5a",
          900: "#001546",
          foreground: "#ffffff",
        },
        // Accent - Gold Family (Design System)
        gold: {
          DEFAULT: '#ffd500',
          50: '#fefce8',
          100: '#fef3c7',
          200: '#fed7aa',
          300: '#fbbf24',
          400: '#fdc500', // Mikado Yellow
          500: '#ffd500', // Gold
          600: '#d97706',
          700: '#b45309',
          800: '#92400e',
          900: '#78350f',
        },
        accent: {
          DEFAULT: "#fdc500", // Mikado Yellow
          50: "#fefce8",
          100: "#fef3c7",
          200: "#fed7aa",
          300: "#fbbf24",
          400: "#fdc500",
          500: "#ffd500",
          600: "#d97706",
          700: "#b45309",
          foreground: "#00296b",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        // Semantic Colors (Design System)
        success: {
          DEFAULT: '#10b981',
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
        },
        warning: {
          DEFAULT: '#fdc500',
          50: '#fefce8',
          100: '#fef3c7',
          500: '#fdc500',
        },
        error: {
          DEFAULT: '#dc2626',
          50: '#fef2f2',
          100: '#fee2e2',
          500: '#dc2626',
          600: '#b91c1c',
        },
        info: {
          DEFAULT: '#00509d',
          50: '#f0f6ff',
          100: '#dbeafe',
          500: '#00509d',
        },
        // Neutral Colors (Design System)
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        // Meeting topics page (/meetings/[id]) only
        ag: {
          navy: { DEFAULT: '#003153', 700: '#0B4468', 600: '#02436C' },
          teal: {
            DEFAULT: '#0D98BA',
            300: '#5CC4DE',
            600: '#0A7F9C',
            700: '#075E74',
            50: '#E7F6FA',
            100: '#CDEEF5',
          },
          sky: { DEFAULT: '#87CEEB', 100: '#CFE6F0' },
          sun: { DEFAULT: '#FFBA00', 50: '#FFF5D6', 600: '#B77900', 700: '#6B4700' },
          gold: '#FFD27A',
          canvas: '#F2F5F7',
          surface: '#FFFFFF',
          sunken: '#EEF2F5',
          line: { DEFAULT: '#E2E8EC', strong: '#C9D4DB' },
          ink: { DEFAULT: '#0F1E28', 2: '#3B4B56', 3: '#66757F' },
          danger: '#B3261E',
          success: { DEFAULT: '#12805C', 50: '#E4F4EC' },
          live: '#4ADE80',
        },
      },
      borderRadius: {
        'ag-sm': '10px',
        'ag-md': '14px',
        'ag-lg': '20px',
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      boxShadow: {
        'ag-1': '0 1px 2px rgba(15,30,40,.05), 0 1px 1px rgba(15,30,40,.03)',
        'ag-2': '0 8px 20px -8px rgba(15,30,40,.18), 0 2px 4px -2px rgba(15,30,40,.06)',
        'ag-3': '0 18px 36px -14px rgba(0,49,83,.45)',
      },
      keyframes: {
        "ag-pulse": {
          "0%": { boxShadow: "0 0 0 0 rgba(74,222,128,.55)" },
          "70%": { boxShadow: "0 0 0 7px rgba(74,222,128,0)" },
          "100%": { boxShadow: "0 0 0 0 rgba(74,222,128,0)" },
        },
        "ag-shake": {
          "20%, 60%": { transform: "translateX(-4px)" },
          "40%, 80%": { transform: "translateX(4px)" },
        },
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "slide-in": {
          "0%": { transform: "translateX(100%)", opacity: "0" },
          "100%": { transform: "translateX(0)", opacity: "1" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.9", transform: "scale(1.05)" },
        },
        "float-soft": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-4px)" },
        },
        "shine-sweep": {
          "0%": { transform: "translateX(-150%) skewX(-20deg)" },
          "40%, 100%": { transform: "translateX(250%) skewX(-20deg)" },
        },
      },
      animation: {
        "ag-pulse": "ag-pulse 2.2s infinite",
        "ag-shake": "ag-shake 380ms",
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "slide-in": "slide-in 0.3s ease-out",
        "fade-in": "fade-in 0.3s ease-out",
        "pulse-soft": "pulse-soft 2s ease-in-out infinite",
        "float-soft": "float-soft 3.5s ease-in-out infinite",
        "shine-sweep": "shine-sweep 3.5s ease-in-out infinite",
      },
      fontFamily: {
        sans: ['var(--font-hebrew)', 'system-ui', 'sans-serif'],
        formal: ['var(--font-formal)', 'serif'],
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    require("@tailwindcss/forms"),
    require("@tailwindcss/typography"),
    require("tailwindcss-rtl"),
  ],
}

export default config