import { Feather } from '@expo/vector-icons';
import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { useTheme } from '../../theme/ThemeContext';
import { RADII, TYPOGRAPHY } from '../../theme/tokens';

interface DisclaimerBannerProps {
  text?: string;
  style?: StyleProp<ViewStyle>;
}

const DEFAULT_DISCLAIMER =
  'Educational decision support only — not financial or investment advice. Prices reflect delayed or historical completed sessions; directional model scores are uncalibrated estimates.';

export function DisclaimerBanner({
  text = DEFAULT_DISCLAIMER,
  style,
}: DisclaimerBannerProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surfaceSubtle,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      <Feather
        name="info"
        size={14}
        color={colors.textMuted}
        style={styles.icon}
      />
      <Text style={[TYPOGRAPHY.metadata, styles.text, { color: colors.textMuted }]}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  icon: {
    marginTop: 1,
    marginRight: 8,
  },
  text: {
    flex: 1,
  },
});
