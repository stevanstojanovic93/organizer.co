// Brand palette: anthracite and beige swap roles between themes.
//   Dark mode:  anthracite background, beige foreground
//   Light mode: beige background, anthracite foreground
// Starting values until the logo is final; the accent colour is still open, so
// `primary` uses the foreground colour (shadcn's neutral approach).
//
// These hex values mirror the HSL CSS variables in apps/mobile/src/global.css, which
// is what components use through Tailwind classes. Use these only where a class
// can't reach (status bar, navigation theme, splash screen). All text/background
// pairs below have a contrast ratio of at least 4.5:1.

export const brand = {
  anthracite: '#2B2D2F',
  beige: '#E8DFD0',
} as const;

export const palette = {
  light: {
    background: brand.beige,
    foreground: brand.anthracite,
    card: '#F1EBE1',
    muted: '#DDD3C2',
    mutedForeground: '#5E5A53',
    border: '#CFC4B1',
    primary: brand.anthracite,
    primaryForeground: brand.beige,
    feature: '#D0E2D9',
    featureForeground: '#315548',
    destructive: '#B42318',
    destructiveForeground: brand.beige,
  },
  dark: {
    background: brand.anthracite,
    foreground: brand.beige,
    card: '#34373A',
    muted: '#3D4043',
    mutedForeground: '#B3AA9C',
    border: '#4A4D51',
    primary: brand.beige,
    primaryForeground: brand.anthracite,
    feature: '#30463E',
    featureForeground: '#B1DCC9',
    destructive: '#F97066',
    destructiveForeground: brand.anthracite,
  },
} as const;

export type ColorScheme = keyof typeof palette;
