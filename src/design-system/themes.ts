export type ThemeMode = 'dark' | 'light';

export type ThemeColors = {
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  accentContrast: string;
  positive: string;
  // Automotive HMI / HUD semantic tokens (Phase 2.13B)
  canvasBase: string;
  glassSurface: string;
  glassSurfaceStrong: string;
  glassBorder: string;
  glassBorderActive: string;
  glassHighlight: string;
  dockSurface: string;
  scrimTop: string;
  scrimBottom: string;
  textMuted: string;
};

export const themes: Record<ThemeMode, ThemeColors> = {
  dark: {
    background: '#070B12',
    surface: '#111826',
    surfaceElevated: '#1A2436',
    border: '#263245',
    textPrimary: '#F5F7FA',
    textSecondary: '#C6D5ED',
    accent: '#8EC5FF',
    accentContrast: '#07111F',
    positive: '#7DDEB5',
    canvasBase: '#060A11',
    glassSurface: 'rgba(11, 21, 47, 0.48)',
    glassSurfaceStrong: 'rgba(9, 21, 52, 0.82)',
    glassBorder: 'rgba(255, 255, 255, 0.24)',
    glassBorderActive: 'rgba(142, 197, 255, 0.45)',
    glassHighlight: 'rgba(255, 255, 255, 0.08)',
    dockSurface: 'rgba(14, 28, 61, 0.64)',
    scrimTop: 'rgba(5, 9, 16, 0.58)',
    scrimBottom: 'rgba(5, 9, 16, 0.72)',
    textMuted: 'rgba(245, 247, 250, 0.55)',
  },

  light: {
    background: '#EBF0F6',
    surface: '#FFFFFF',
    surfaceElevated: '#E2E9F2',
    border: '#CFD8E3',
    textPrimary: '#101824',
    textSecondary: '#4E5D70',
    accent: '#185CA9',
    accentContrast: '#FFFFFF',
    positive: '#176E4D',
    canvasBase: '#DCE4EE',
    glassSurface: 'rgba(255, 255, 255, 0.74)',
    glassSurfaceStrong: 'rgba(245, 249, 255, 0.72)',
    glassBorder: 'rgba(16, 24, 36, 0.11)',
    glassBorderActive: 'rgba(24, 92, 169, 0.40)',
    glassHighlight: 'rgba(255, 255, 255, 0.65)',
    dockSurface: 'rgba(241, 247, 255, 0.72)',
    scrimTop: 'rgba(235, 240, 246, 0.65)',
    scrimBottom: 'rgba(235, 240, 246, 0.70)',
    textMuted: 'rgba(16, 24, 36, 0.55)',
  },
};

export const accentOptions = [
  { value: 'blue', label: 'Tonsu Drive Blue' },
  { value: 'cyan', label: 'Cyan' },
  { value: 'emerald', label: 'Emerald' },
  { value: 'amber', label: 'Amber' },
  { value: 'red', label: 'Red' },
  { value: 'violet', label: 'Violet' },
  { value: 'monochrome', label: 'Monochrome' },
] as const;

export type AccentColor = (typeof accentOptions)[number]['value'];

const accentPalette: Record<
  Exclude<AccentColor, 'blue'>,
  Record<ThemeMode, string>
> = {
  cyan: { light: '#006272', dark: '#64E3F3' },
  emerald: { light: '#086649', dark: '#65E5AC' },
  amber: { light: '#805100', dark: '#FFD078' },
  red: { light: '#A32A3D', dark: '#FF9A9F' },
  violet: { light: '#6543A7', dark: '#C8ADFF' },
  monochrome: { light: '#384454', dark: '#E1E7EF' },
};

export function resolveThemeColors(
  mode: ThemeMode,
  selected: AccentColor,
): ThemeColors {
  const base = themes[mode];
  if (selected === 'blue') return base;
  const accent = accentPalette[selected][mode];
  return {
    ...base,
    accent,
    glassBorderActive: accent + (mode === 'dark' ? '73' : '66'),
  };
}
