import { Feather } from '@expo/vector-icons';
import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { useTheme } from '../../theme/ThemeContext';
import { RADII, TYPOGRAPHY } from '../../theme/tokens';

export type FormAlertVariant = 'error' | 'success' | 'info' | 'warning';

interface FormAlertProps {
  variant?: FormAlertVariant;
  message: string;
  style?: StyleProp<ViewStyle>;
}

export function FormAlert({ variant = 'error', message, style }: FormAlertProps) {
  const { colors } = useTheme();
  const palette = {
    error: { bg: colors.riskHighFill, fg: colors.riskHighText, icon: 'alert-circle' as const },
    success: { bg: colors.riskLowFill, fg: colors.riskLowText, icon: 'check-circle' as const },
    warning: { bg: colors.riskModFill, fg: colors.riskModText, icon: 'alert-triangle' as const },
    info: { bg: colors.surfaceSubtle, fg: colors.textSecondary, icon: 'info' as const },
  }[variant];

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.box, { backgroundColor: palette.bg, borderColor: palette.bg }, style]}
    >
      <Feather name={palette.icon} size={16} color={palette.fg} style={styles.icon} />
      <Text style={[TYPOGRAPHY.body, { color: palette.fg, flex: 1 }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  icon: {
    marginRight: 8,
    marginTop: 2,
  },
});
