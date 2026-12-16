// Reformer semantic colors converted to sRGB for React Native.
// Keep these values in sync with the HSL variables in apps/mobile/src/global.css.
export const brand = {
  anthracite: '#2B2D2F',
  beige: '#E8DFD0',
} as const;

export const palette = {
  light: {
    background: '#F6F3EC',
    foreground: '#1B1814',
    card: '#FCFAF6',
    primary: '#3F668E',
    primaryForeground: '#FCFAF6',
    primarySoftForeground: '#253F59',
    secondary: '#1C7B5A',
    secondaryForeground: '#FCFAF6',
    muted: '#EBE5DC',
    mutedForeground: '#443F39',
    accent: '#AD4216',
    accentForeground: '#FCFAF6',
    feature: '#D8F2E9',
    featureForeground: '#26443B',
    destructive: '#A21A1B',
    destructiveForeground: '#FCFAF6',
    destructiveSoft: '#FFE2DE',
    border: '#DBD3C7',
    input: '#ACA397',
    ring: '#3F668E',
  },
  dark: {
    background: '#181613',
    foreground: '#F6F3EC',
    card: '#24211E',
    primary: '#A1C1E4',
    primaryForeground: '#172839',
    primarySoftForeground: '#172839',
    secondary: '#69D6AA',
    secondaryForeground: '#162B25',
    muted: '#34302B',
    mutedForeground: '#DBD3C7',
    accent: '#F39B71',
    accentForeground: '#42170A',
    feature: '#26443B',
    featureForeground: '#BCE5D7',
    destructive: '#FB9890',
    destructiveForeground: '#551112',
    destructiveSoft: '#551112',
    border: '#34302B',
    input: '#4F4943',
    ring: '#84A8CE',
  },
} as const;

export type ColorScheme = keyof typeof palette;
