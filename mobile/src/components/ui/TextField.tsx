import { Feather } from '@expo/vector-icons';
import React, { forwardRef, useState } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';

import { useTheme } from '../../theme/ThemeContext';
import { MIN_TOUCH_TARGET, RADII, TYPOGRAPHY } from '../../theme/tokens';
import { FeatherIconName } from './Badge';

interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  icon?: FeatherIconName;
  error?: string | null;
  hint?: string;
  /** Renders a show/hide toggle and masks input by default. */
  password?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

export type TextInputHandle = React.ComponentRef<typeof TextInput>;

export const TextField = forwardRef<TextInputHandle, TextFieldProps>(function TextField(
  { label, icon, error, hint, password = false, containerStyle, onFocus, onBlur, ...inputProps },
  ref,
) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const borderColor = error ? colors.riskHighText : focused ? colors.accent : colors.border;

  return (
    <View style={containerStyle}>
      <Text style={[TYPOGRAPHY.bodyStrong, styles.label, { color: colors.textPrimary }]}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          { backgroundColor: colors.surface, borderColor },
          focused && !error && styles.focused,
        ]}
      >
        {icon ? (
          <Feather name={icon} size={16} color={focused ? colors.accent : colors.textMuted} style={styles.leadingIcon} />
        ) : null}
        <TextInput
          ref={ref}
          {...inputProps}
          secureTextEntry={password && !revealed}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={label}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[TYPOGRAPHY.body, {fontSize:16}, styles.input, { color: colors.textPrimary }]}
        />
        {password ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
            onPress={() => setRevealed((v) => !v)}
            hitSlop={8}
            style={styles.trailingBtn}
          >
            <Feather name={revealed ? 'eye-off' : 'eye'} size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <View style={styles.messageRow} accessibilityLiveRegion="polite">
          <Feather name="alert-circle" size={12} color={colors.riskHighText} />
          <Text style={[TYPOGRAPHY.metadata, { color: colors.riskHighText, flex: 1 }]}>{error}</Text>
        </View>
      ) : hint ? (
        <Text style={[TYPOGRAPHY.metadata, styles.hint, { color: colors.textMuted }]}>{hint}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  label: {
    marginBottom: 6,
  },
  inputRow: {
    minHeight: MIN_TOUCH_TARGET + 4,
    borderWidth: 1,
    borderRadius: RADII.control,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  focused: {
    borderWidth: 1.5,
  },
  leadingIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    paddingVertical: 10,
  },
  trailingBtn: {
    minWidth: 32,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  hint: {
    marginTop: 6,
  },
});
