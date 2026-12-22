import { Feather } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AuthLayout } from '../components/auth/AuthLayout';
import { ServerSettingsPanel } from '../components/auth/ServerSettingsPanel';
import { Button, FormAlert, TextField } from '../components/ui';
import { describeAuthError, useAuth } from '../context/AuthContext';
import { AuthStackParamList } from '../navigation/types';
import { useTheme } from '../theme/ThemeContext';
import { FONT_FAMILIES, MIN_TOUCH_TARGET, RADII, TYPOGRAPHY } from '../theme/tokens';
import {
  checkPassword,
  validateEmail,
  validateFullName,
  validateNewPassword,
} from '../utils/validation';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;

export function SignUpScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { signUp } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [nameError, setNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const pwChecks = useMemo(() => checkPassword(password), [password]);

  const handleSignUp = async () => {
    setSubmitError(null);
    const nErr = validateFullName(fullName);
    const eErr = validateEmail(email);
    const pErr = validateNewPassword(password);
    const cErr =
      !confirmPassword
        ? 'Please confirm your password.'
        : confirmPassword !== password
          ? 'Passwords do not match.'
          : null;

    setNameError(nErr);
    setEmailError(eErr);
    setPasswordError(pErr);
    setConfirmError(cErr);

    if (nErr || eErr || pErr || cErr) return;

    setSubmitting(true);
    try {
      await signUp({ fullName, email, password });
    } catch (err) {
      setSubmitError(describeAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const ruleRow = (met: boolean, text: string) => (
    <View style={styles.ruleItem} key={text}>
      <Feather
        name={met ? 'check-circle' : 'circle'}
        size={13}
        color={met ? colors.riskLowText : colors.textMuted}
      />
      <Text
        style={[
          TYPOGRAPHY.metadata,
          { color: met ? colors.textPrimary : colors.textMuted },
        ]}
      >
        {text}
      </Text>
    </View>
  );

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Set up a personal FinPilot profile with isolated preferences and portfolio tracking."
      footer={__DEV__ ? <ServerSettingsPanel /> : null}
    >
      {submitError ? <FormAlert variant="error" message={submitError} /> : null}

      <TextField
        label="Full Name"
        icon="user"
        value={fullName}
        onChangeText={(text) => {
          setFullName(text);
          if (nameError) setNameError(null);
        }}
        placeholder="Ana Lee"
        autoCapitalize="words"
        autoComplete="name"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        error={nameError}
      />

      <TextField
        ref={emailRef}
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

      <View style={styles.passwordSection}>
        <TextField
          ref={passwordRef}
          label="Password"
          icon="lock"
          password
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            if (passwordError) setPasswordError(null);
          }}
          placeholder="Create a strong password"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          onSubmitEditing={() => confirmRef.current?.focus()}
          error={passwordError}
        />

        <View
          style={[
            styles.rulesCard,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
          ]}
        >
          {ruleRow(pwChecks.length, '8–128 characters')}
          {ruleRow(pwChecks.letter, 'Contains at least one letter')}
          {ruleRow(pwChecks.number, 'Contains at least one number')}
        </View>
      </View>

      <TextField
        ref={confirmRef}
        label="Confirm Password"
        icon="check-square"
        password
        value={confirmPassword}
        onChangeText={(text) => {
          setConfirmPassword(text);
          if (confirmError) setConfirmError(null);
        }}
        placeholder="Re-enter your password"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={handleSignUp}
        error={confirmError}
      />

      <Button
        label="Create Account"
        icon="user-plus"
        variant="primary"
        onPress={handleSignUp}
        loading={submitting}
        fullWidth
      />

      <View style={[styles.dividerRow, { borderTopColor: colors.border }]}>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          Already have an account?
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign in instead"
          onPress={() => navigation.navigate('SignIn')}
          style={({ pressed }) => [styles.linkBtn, pressed && { opacity: 0.7 }]}
        >
          <Feather name="arrow-left" size={14} color={colors.accent} />
          <Text style={[styles.linkText, { color: colors.accent }]}>Sign in</Text>
        </Pressable>
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  passwordSection: {
    gap: 8,
  },
  rulesCard: {
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  ruleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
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
});
