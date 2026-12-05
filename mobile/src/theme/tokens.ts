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
  background: '#FAF8F5',
  surface: '#FFFFFF',
  surfaceSubtle: '#F1EFEA',
  border: '#E8E4DE',
  textPrimary: '#18181B',
  textSecondary: '#52525B',
  textMuted: '#71717A',
  accent: '#14532D',
  accentSoft: '#DCFCE7',
  onAccent: '#FFFFFF',
  riskLowText: '#15803D',
  riskLowFill: '#DCFCE7',
  riskModText: '#B45309',
  riskModFill: '#FEF3C7',
  riskHighText: '#B91C1C',
  riskHighFill: '#FEE2E2',
  chartGrid: '#E8E4DE',
  chartSecondaryLine: '#52525B',
  chartTertiaryLine: '#B45309',
};

export const DARK_COLORS: ColorPalette = {
  background: '#09090B',
  surface: '#141417',
  surfaceSubtle: '#1E1E22',
  border: '#27272A',
  textPrimary: '#F4F4F5',
  textSecondary: '#D4D4D8',
  textMuted: '#A1A1AA',
  accent: '#34D399',
  accentSoft: '#064E3B',
  onAccent: '#09090B',
  riskLowText: '#4ADE80',
  riskLowFill: '#052E16',
  riskModText: '#FBBF24',
  riskModFill: '#451A03',
  riskHighText: '#F87171',
  riskHighFill: '#450A0A',
  chartGrid: '#27272A',
  chartSecondaryLine: '#A1A1AA',
  chartTertiaryLine: '#FBBF24',
};

export const FONT_FAMILIES = {
  regular: 'Inter_400Regular',
  semiBold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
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
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  heroMetric: {
    fontFamily: FONT_FAMILIES.bold,
    fontSize: 28,
    lineHeight: 34,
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
  screenHorizontal: 16,
  cardPadding: 16,
  cardGap: 12,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const RADII = {
  card: 12,
  control: 10,
  pill: 999,
} as const;

export const MIN_TOUCH_TARGET = 44;
