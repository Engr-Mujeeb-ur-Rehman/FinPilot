import { Feather } from '@expo/vector-icons';
import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../../theme/tokens';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { colors } = useTheme();

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.column}>
            <View style={styles.brandRow}>
              <View style={[styles.logo, { backgroundColor: colors.accent }]}>
                <Feather name="navigation" size={18} color={colors.onAccent} />
              </View>
              <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>FinPilot</Text>
            </View>

            <Text style={[TYPOGRAPHY.screenTitle, styles.title, { color: colors.textPrimary }]}>
              {title}
            </Text>
            <Text style={[TYPOGRAPHY.body, styles.subtitle, { color: colors.textSecondary }]}>
              {subtitle}
            </Text>

            <View
              style={[styles.formCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              {children}
            </View>

            {footer ? <View style={styles.footer}>{footer}</View> : null}

            <Text style={[TYPOGRAPHY.metadata, styles.disclaimer, { color: colors.textMuted }]}>
              Educational decision-support only. FinPilot is not a brokerage and does not provide
              personalized investment advice.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.screenHorizontal,
    paddingVertical: 24,
  },
  column: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 28,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 26,
    lineHeight: 32,
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 20,
  },
  formCard: {
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: SPACING.cardPadding + 4,
    gap: 16,
  },
  footer: {
    marginTop: 16,
    gap: 12,
  },
  disclaimer: {
    marginTop: 24,
    textAlign: 'center',
  },
});
