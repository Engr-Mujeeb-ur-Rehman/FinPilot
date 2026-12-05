import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { useTheme } from '../../theme/ThemeContext';
import { FONT_FAMILIES, TABULAR_NUMS, TYPOGRAPHY } from '../../theme/tokens';

interface MetricRowProps {
  label: string;
  value: string;
  secondaryValue?: string;
  valueTone?: 'default' | 'low' | 'moderate' | 'high' | 'accent';
  divider?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function MetricRow({
  label,
  value,
  secondaryValue,
  valueTone = 'default',
  divider = false,
  style,
}: MetricRowProps) {
  const { colors } = useTheme();

  const valueColor = {
    default: colors.textPrimary,
    low: colors.riskLowText,
    moderate: colors.riskModText,
    high: colors.riskHighText,
    accent: colors.accent,
  }[valueTone];

  return (
    <View
      style={[
        styles.row,
        divider && { borderBottomWidth: 1, borderBottomColor: colors.border },
        style,
      ]}
    >
      <Text style={[TYPOGRAPHY.body, styles.label, { color: colors.textSecondary }]}>
        {label}
      </Text>
      <View style={styles.right}>
        <Text
          style={[
            styles.value,
            TABULAR_NUMS,
            { color: valueColor },
          ]}
        >
          {value}
        </Text>
        {secondaryValue ? (
          <Text
            style={[
              TYPOGRAPHY.metadata,
              TABULAR_NUMS,
              styles.secondary,
              { color: colors.textMuted },
            ]}
          >
            {secondaryValue}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  label: {
    flex: 1,
    paddingRight: 12,
  },
  right: {
    alignItems: 'flex-end',
  },
  value: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  secondary: {
    marginTop: 2,
  },
});
