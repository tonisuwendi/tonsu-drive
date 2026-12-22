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
};

export const themes: Record<ThemeMode, ThemeColors> = {
  dark: {
    background: '#0B0E13',
    surface: '#12161E',
    surfaceElevated: '#1B222C',
    border: '#29313C',
    textPrimary: '#F5F7FA',
    textSecondary: '#9BA6B5',
    accent: '#A9CFFF',
    accentContrast: '#09111D',
    positive: '#7DDEB5',
  },

  light: {
    background: '#F3F5F7',
    surface: '#FFFFFF',
    surfaceElevated: '#E8EDF3',
    border: '#D8DFE7',
    textPrimary: '#111820',
    textSecondary: '#586674',
    accent: '#185CA9',
    accentContrast: '#FFFFFF',
    positive: '#176E4D',
  },
};
