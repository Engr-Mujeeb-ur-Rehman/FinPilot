import { Feather } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';
import { Button } from './Button';
import { Card } from './Card';

export type StateViewKind = 'loading' | 'empty' | 'error' | 'offline' | 'stale';

interface StateViewProps {
  kind: StateViewKind;
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  skeletonCount?: number;
  style?: StyleProp<ViewStyle>;
}

function SkeletonCard() {
  const { colors } = useTheme();
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 750, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Card style={styles.skeletonCard}>
      <Animated.View
        style={[
          styles.skeletonBar,
          { width: '42%', height: 14, backgroundColor: colors.surfaceSubtle, opacity: pulse },
        ]}
      />
      <Animated.View
        style={[
          styles.skeletonBar,
          { width: '78%', height: 22, marginTop: 10, backgroundColor: colors.surfaceSubtle, opacity: pulse },
        ]}
      />
      <Animated.View
        style={[
          styles.skeletonBar,
          { width: '60%', height: 12, marginTop: 10, backgroundColor: colors.surfaceSubtle, opacity: pulse },
        ]}
      />
    </Card>
  );
}

export function StateView({
  kind,
  title,
  message,
  actionLabel,
  onAction,
  skeletonCount = 3,
  style,
}: StateViewProps) {
  const { colors } = useTheme();

  if (kind === 'loading') {
    return (
      <View style={[styles.skeletonWrap, style]} accessibilityLabel="Loading content">
        {Array.from({ length: skeletonCount }).map((_, idx) => (
          <SkeletonCard key={idx} />
        ))}
      </View>
    );
  }

  const config = {
    empty: {
      icon: 'inbox' as const,
      iconBg: colors.surfaceSubtle,
      iconColor: colors.textSecondary,
      defaultTitle: 'Nothing here yet',
      defaultMessage: 'Add data or adjust your filter to view results.',
    },
    error: {
      icon: 'alert-circle' as const,
      iconBg: colors.riskHighFill,
      iconColor: colors.riskHighText,
      defaultTitle: 'Unable to load data',
      defaultMessage: 'Check your input or try refreshing.',
    },
    offline: {
      icon: 'wifi-off' as const,
      iconBg: colors.riskModFill,
      iconColor: colors.riskModText,
      defaultTitle: 'Backend offline',
      defaultMessage: 'Unable to reach the FastAPI server on your configured LAN URL.',
    },
    stale: {
      icon: 'clock' as const,
      iconBg: colors.riskModFill,
      iconColor: colors.riskModText,
      defaultTitle: 'Market data may be stale',
      defaultMessage: 'Refresh to fetch the latest completed trading session.',
    },
  }[kind];

  return (
    <Card style={[styles.stateCard, style]}>
      <View style={[styles.iconCircle, { backgroundColor: config.iconBg }]}>
        <Feather name={config.icon} size={22} color={config.iconColor} />
      </View>
      <Text style={[TYPOGRAPHY.sectionHeader, styles.title, { color: colors.textPrimary }]}>
        {title ?? config.defaultTitle}
      </Text>
      <Text style={[TYPOGRAPHY.body, styles.message, { color: colors.textSecondary }]}>
        {message ?? config.defaultMessage}
      </Text>
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          variant={kind === 'offline' || kind === 'stale' ? 'outline' : 'primary'}
          style={styles.cta}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  skeletonWrap: {
    gap: SPACING.cardGap,
  },
  skeletonCard: {
    minHeight: 92,
    justifyContent: 'center',
  },
  skeletonBar: {
    borderRadius: 6,
  },
  stateCard: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    textAlign: 'center',
  },
  message: {
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 300,
  },
  cta: {
    marginTop: 16,
    minWidth: 160,
  },
});
