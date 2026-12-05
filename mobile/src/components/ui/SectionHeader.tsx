import { Feather } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { useTheme } from '../../theme/ThemeContext';
import { FONT_FAMILIES, MIN_TOUCH_TARGET, TYPOGRAPHY } from '../../theme/tokens';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  metadata?: string;
  actionLabel?: string;
  onActionPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({
  title,
  subtitle,
  metadata,
  actionLabel,
  onActionPress,
  style,
}: SectionHeaderProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, style]}>
      <View style={styles.left}>
        <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>{title}</Text>
        {subtitle ? (
          <Text style={[TYPOGRAPHY.metadata, styles.subtitle, { color: colors.textMuted }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {actionLabel && onActionPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onActionPress}
          style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}
        >
          <Text style={[styles.actionText, { color: colors.accent }]}>{actionLabel}</Text>
          <Feather name="chevron-right" size={16} color={colors.accent} />
        </Pressable>
      ) : metadata ? (
        <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>{metadata}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  left: {
    flex: 1,
    paddingRight: 8,
  },
  subtitle: {
    marginTop: 2,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH_TARGET,
    paddingLeft: 8,
    justifyContent: 'flex-end',
  },
  actionText: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 13,
    fontWeight: '600',
    marginRight: 2,
  },
});
