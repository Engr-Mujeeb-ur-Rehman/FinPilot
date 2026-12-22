import { Feather } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AuthLayout } from '../components/auth/AuthLayout';
import { ServerSettingsPanel } from '../components/auth/ServerSettingsPanel';
import { Badge, Button, FormAlert, TextField } from '../components/ui';
import { describeAuthError, useAuth } from '../context/AuthContext';
import { AuthStackParamList } from '../navigation/types';
import { useTheme } from '../theme/ThemeContext';
import { FONT_FAMILIES, MIN_TOUCH_TARGET, RADII, TYPOGRAPHY } from '../theme/tokens';
import { validateEmail } from '../utils/validation';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignIn'>;

export function SignInScreen({ navigation, route }: Props) {
  const { colors, isDark, toggleQuickTheme } = useTheme();
  const { signIn, notice, clearNotice } = useAuth();

  const [email, setEmail] = useState(route.params?.prefillEmail ?? '');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (route.params?.prefillEmail) {
      setEmail(route.params.prefillEmail);
    }
  }, [route.params?.prefillEmail]);

  const handleSignIn = async (overrideEmail?: string, overridePassword?: string) => {
    const targetEmail = (overrideEmail ?? email).trim();
    const targetPassword = overridePassword ?? password;

    clearNotice();
    setSubmitError(null);

    const nextEmailErr = validateEmail(targetEmail);
    const nextPassErr = targetPassword ? null : 'Password is required.';
    setEmailError(nextEmailErr);
    setPasswordError(nextPassErr);
    if (nextEmailErr || nextPassErr) return;

    setSubmitting(true);
    try {
      await signIn(targetEmail, targetPassword);
    } catch (err) {
      setSubmitError(describeAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const applyQuickAccount = (presetEmail: string, presetPassword: string) => {
    clearNotice();
    setSubmitError(null);
    setEmailError(null);
    setPasswordError(null);
    setEmail(presetEmail);
    setPassword(presetPassword);
  };

  return (
    <AuthLayout
      title="Sign in to FinPilot"
      subtitle="Access your portfolio risk workspace, saved predictions, and account preferences."
      footer={
        <>
          {__DEV__ && (
          <View
            style={[
              styles.demoBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.demoHeader}>
              <Badge variant="accent" icon="key" label="Local Demo Accounts" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                onPress={toggleQuickTheme}
                style={({ pressed }) => [
                  styles.themeToggle,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  pressed && { opacity: 0.75 },
                ]}
              >
                <Feather name={isDark ? 'sun' : 'moon'} size={14} color={colors.textSecondary} />
                <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>
                  {isDark ? 'Light' : 'Dark'}
                </Text>
              </Pressable>
            </View>
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
              Tap a seeded role to prefill credentials for local evaluation:
            </Text>
            <View style={styles.demoRow}>
              <Button
                label="User Demo"
                icon="user"
                variant="secondary"
                onPress={() => applyQuickAccount('demo@finpilot.local', 'Demo@12345')}
                disabled={submitting}
                style={styles.flexBtn}
              />
              <Button
                label="Admin Panel"
                icon="shield"
                variant="secondary"
                onPress={() => applyQuickAccount('admin@finpilot.local', 'Admin@12345')}
                disabled={submitting}
                style={styles.flexBtn}
              />
            </View>
          </View>

          )}
          {__DEV__ && <ServerSettingsPanel />}
        </>
      }
    >
      {notice ? <FormAlert variant="warning" message={notice} /> : null}
      {submitError ? <FormAlert variant="error" message={submitError} /> : null}

      <TextField
        label="Email Address"
        icon="mail"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          if (emailError) setEmailError(null);
          if (submitError) setSubmitError(null);
        }}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        error={emailError}
      />

      <TextField
        ref={passwordRef}
        label="Password"
        icon="lock"
        password
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          if (passwordError) setPasswordError(null);
          if (submitError) setSubmitError(null);
        }}
        placeholder="Enter your password"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="password"
        returnKeyType="go"
        onSubmitEditing={() => handleSignIn()}
        error={passwordError}
      />

      <Button
        label="Sign In"
        icon="log-in"
        variant="primary"
        onPress={() => handleSignIn()}
        loading={submitting}
        fullWidth
      />

      <View style={[styles.dividerRow, { borderTopColor: colors.border }]}>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          New to FinPilot?
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create an account"
          onPress={() => {
            clearNotice();
            navigation.navigate('SignUp');
          }}
          style={({ pressed }) => [styles.linkBtn, pressed && { opacity: 0.7 }]}
        >
          <Text style={[styles.linkText, { color: colors.accent }]}>Create an account</Text>
          <Feather name="arrow-right" size={14} color={colors.accent} />
        </Pressable>
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  dividerRow: {
    borderTopWidth: 1,
    paddingTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  linkBtn: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 4,
  },
  linkText: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 14,
    fontWeight: '600',
  },
  demoBox: {
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 14,
    gap: 10,
  },
  demoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  themeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  demoRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flexBtn: {
    flex: 1,
  },
});
