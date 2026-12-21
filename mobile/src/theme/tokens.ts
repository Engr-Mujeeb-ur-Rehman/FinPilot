import { TextStyle } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export interface ColorPalette {
  background: string;
  surface: string;
  surfaceSubtle: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  riskLowText: string;
  riskLowFill: string;
  riskModText: string;
  riskModFill: string;
  riskHighText: string;
  riskHighFill: string;
  chartGrid: string;
  chartSecondaryLine: string;
  chartTertiaryLine: string;
}

export const LIGHT_COLORS: ColorPalette = {
  background: '#F5F3ED',
  surface: '#FFFFFF',
  surfaceSubtle: '#E7EDE2',
  border: '#DDDFD6',
  textPrimary: '#26382F',
  textSecondary: '#4D6255',
  textMuted: '#53675B',
  accent: '#263E35',
  accentSoft: '#CEED9A',
  onAccent: '#FFFFFF',
  riskLowText: '#236335',
  riskLowFill: '#CEED9A',
  riskModText: '#875321',
  riskModFill: '#F4E8D5',
  riskHighText: '#A44335',
  riskHighFill: '#F8E7E1',
  chartGrid: '#DDDFD6',
  chartSecondaryLine: '#617269',
  chartTertiaryLine: '#875321',
};

export const DARK_COLORS: ColorPalette = {
  background: '#142019',
  surface: '#213129',
  surfaceSubtle: '#2B4031',
  border: '#3D5043',
  textPrimary: '#EDF3E8',
  textSecondary: '#CED8CA',
  textMuted: '#B6C4B6',
  accent: '#CEED9A',
  accentSoft: '#354F3F',
  onAccent: '#142019',
  riskLowText: '#4ADE80',
  riskLowFill: '#052E16',
  riskModText: '#FBBF24',
  riskModFill: '#451A03',
  riskHighText: '#F87171',
  riskHighFill: '#450A0A',
  chartGrid: '#3D5043',
  chartSecondaryLine: '#B6C4B6',
  chartTertiaryLine: '#FBBF24',
};

export const FONT_FAMILIES = {
  regular: 'Inter_400Regular',
  semiBold: 'Inter_600SemiBold',
  bold: 'Manrope_700Bold',
} as const;

export const TABULAR_NUMS: TextStyle = {
  fontVariant: ['tabular-nums'],
};

export const TYPOGRAPHY: Record<
  'screenTitle' | 'heroMetric' | 'sectionHeader' | 'body' | 'bodyStrong' | 'metadata',
  TextStyle
> = {
  screenTitle: {
    fontFamily: FONT_FAMILIES.bold,
    fontSize: 24, lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  heroMetric: {
    fontFamily: FONT_FAMILIES.bold,
    fontSize: 34, lineHeight: 48,
    fontWeight: '700',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  body: {
    fontFamily: FONT_FAMILIES.regular,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
  },
  bodyStrong: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  metadata: {
    fontFamily: FONT_FAMILIES.regular,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
  },
};

export const SPACING = {
  screenHorizontal: 24,
  cardPadding: 20,
  cardGap: 14,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const RADII = {
  card: 20,
  control: 14,
  pill: 999,
} as const;

export const MIN_TOUCH_TARGET = 44;
