import { Feather } from '@expo/vector-icons';
import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { useTheme } from '../../theme/ThemeContext';
import { FONT_FAMILIES, RADII, TABULAR_NUMS } from '../../theme/tokens';

export type BadgeVariant = 'neutral' | 'low' | 'moderate' | 'high' | 'accent';
export type FeatherIconName = React.ComponentProps<typeof Feather>['name'];

interface BadgeProps {
  variant?: BadgeVariant;
  icon: FeatherIconName;
  label: string;
  tabular?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Badge({
  variant = 'neutral',
  icon,
  label,
  tabular = false,
  style,
}: BadgeProps) {
  const { colors } = useTheme();

  const palette = {
    neutral: { bg: colors.surfaceSubtle, fg: colors.textSecondary, border: colors.border },
    accent: { bg: colors.accentSoft, fg: colors.accent, border: colors.accentSoft },
    low: { bg: colors.riskLowFill, fg: colors.riskLowText, border: colors.riskLowFill },
    moderate: { bg: colors.riskModFill, fg: colors.riskModText, border: colors.riskModFill },
    high: { bg: colors.riskHighFill, fg: colors.riskHighText, border: colors.riskHighFill },
  }[variant];

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[
        styles.pill,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
        style,
      ]}
    >
      <Feather name={icon} size={12} color={palette.fg} style={styles.icon} />
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          { color: palette.fg },
          tabular && TABULAR_NUMS,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  icon: {
    marginRight: 5,
  },
  label: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
});
