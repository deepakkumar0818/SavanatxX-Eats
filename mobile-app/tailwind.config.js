/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      // The same values as src/ui/theme.ts, which is for places that take no class names
      colors: {
        burgundy: '#8F1D1D', brown: '#351714', cream: '#F7F2E9', ink: '#241714', muted: '#777777', line: '#E9DFD0', blush: '#F8E9E6',
        good: '#4CAF50', warn: '#F5A623', bad: '#E53935',
      },
    },
  },
}
