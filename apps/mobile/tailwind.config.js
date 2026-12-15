/** @type {import('tailwindcss').Config} */
module.exports = {
  content: {
    relative: true,
    files: ['./src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  },
  presets: [require('nativewind/preset'), require('@organizer/ui/tailwind-preset')],
};
