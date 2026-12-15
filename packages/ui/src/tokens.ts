// Reformer’s semantic sand, sage and clay palette, converted to sRGB for React Native.
// These values mirror the HSL theme variables in apps/mobile/src/global.css.
export const brand = {
  anthracite: '#2B2D2F',
  beige: '#E8DFD0',
} as const;

export const palette = {
  light: {
    background: '#F6F3EC',
    foreground: '#1B1814',
    card: '#FCFAF6',
    muted: '#EBE5DC',
    mutedForeground: '#443F39',
    border: '#DBD3C7',
    input: '#ACA397',
    ring: '#3D865A',
    primary: '#1D5133',
    primaryForeground: '#FCFAF6',
    feature: '#D4F0DC',
    featureForeground: '#123923',
    accent: '#AD4216',
    accentForeground: '#FCFAF6',
    destructive: '#A21A1B',
    destructiveForeground: '#FCFAF6',
    destructiveSoft: '#FFE2DE',
  },
  dark: {
    background: '#0F0D0B',
    foreground: '#F6F3EC',
    card: '#1B1814',
    muted: '#2A2621',
    mutedForeground: '#DBD3C7',
    border: '#2A2621',
    input: '#443F39',
    ring: '#5CA477',
    primary: '#85C69B',
    primaryForeground: '#0B2516',
    feature: '#0B2516',
    featureForeground: '#ADDFBD',
    accent: '#F39B71',
    accentForeground: '#42170A',
    destructive: '#FB9890',
    destructiveForeground: '#551112',
    destructiveSoft: '#551112',
  },
} as const;

export type ColorScheme = keyof typeof palette;
