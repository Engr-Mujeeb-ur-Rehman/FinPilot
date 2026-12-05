import { Feather } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';

import { useTheme } from '../../theme/ThemeContext';
import { FONT_FAMILIES, MIN_TOUCH_TARGET, RADII } from '../../theme/tokens';
import { FeatherIconName } from './Badge';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: FeatherIconName;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  fullWidth = false,
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;

  const visual = {
    primary: {
      bg: colors.accent,
      border: colors.accent,
      fg: colors.onAccent,
    },
    secondary: {
      bg: colors.surfaceSubtle,
      border: colors.border,
      fg: colors.textPrimary,
    },
    outline: {
      bg: colors.surface,
      border: colors.border,
      fg: colors.textPrimary,
    },
    danger: {
      bg: colors.surface,
      border: colors.riskHighText,
      fg: colors.riskHighText,
    },
  }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        fullWidth && styles.fullWidth,
        {
          backgroundColor: visual.bg,
          borderColor: visual.border,
          opacity: isDisabled ? 0.5 : pressed ? 0.84 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={visual.fg} style={styles.icon} />
      ) : icon ? (
        <Feather name={icon} size={16} color={visual.fg} style={styles.icon} />
      ) : null}
      <Text style={[styles.label, { color: visual.fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADII.control,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  icon: {
    marginRight: 8,
  },
  label: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
});
