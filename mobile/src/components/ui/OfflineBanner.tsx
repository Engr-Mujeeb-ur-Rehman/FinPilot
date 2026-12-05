import { Feather } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { useTheme } from '../../theme/ThemeContext';
import { FONT_FAMILIES, MIN_TOUCH_TARGET, RADII, TYPOGRAPHY } from '../../theme/tokens';

interface OfflineBannerProps {
  visible: boolean;
  retrying?: boolean;
  onRetry: () => void;
  style?: StyleProp<ViewStyle>;
}

export function OfflineBanner({
  visible,
  retrying = false,
  onRetry,
  style,
}: OfflineBannerProps) {
  const { colors } = useTheme();
  if (!visible) return null;

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        {
          backgroundColor: colors.riskModFill,
          borderColor: colors.riskModText,
        },
        style,
      ]}
    >
      <Feather
        name="wifi-off"
        size={16}
        color={colors.riskModText}
        style={styles.icon}
      />
      <Text style={[TYPOGRAPHY.body, styles.message, { color: colors.riskModText }]}>
        Backend offline — viewing sample data
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Retry backend connection"
        onPress={onRetry}
        disabled={retrying}
        style={({ pressed }) => [
          styles.retryBtn,
          {
            borderColor: colors.riskModText,
            opacity: retrying ? 0.5 : pressed ? 0.75 : 1,
          },
        ]}
      >
        <Text style={[styles.retryText, { color: colors.riskModText }]}>
          {retrying ? 'Checking…' : 'Retry'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
    minHeight: MIN_TOUCH_TARGET,
  },
  icon: {
    marginRight: 8,
  },
  message: {
    flex: 1,
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    marginRight: 8,
  },
  retryBtn: {
    minHeight: MIN_TOUCH_TARGET - 8,
    minWidth: 64,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 12,
    fontWeight: '600',
  },
});
