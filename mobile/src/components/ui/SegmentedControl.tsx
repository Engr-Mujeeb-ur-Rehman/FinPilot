import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { useTheme } from '../../theme/ThemeContext';
import { FONT_FAMILIES, MIN_TOUCH_TARGET, RADII } from '../../theme/tokens';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  style?: StyleProp<ViewStyle>;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: SegmentedControlProps<T>) {
  const { colors } = useTheme();

  return (
    <View
      accessibilityRole="radiogroup"
      style={[
        styles.track,
        {
          backgroundColor: colors.surfaceSubtle,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.segment,
              active && {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
              },
              pressed && !active && { opacity: 0.7 },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: active ? colors.textPrimary : colors.textSecondary,
                  fontFamily: active ? FONT_FAMILIES.semiBold : FONT_FAMILIES.regular,
                  fontWeight: active ? '600' : '400',
                },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: RADII.control,
    borderWidth: 1,
    padding: 3,
    minHeight: MIN_TOUCH_TARGET + 4,
  },
  segment: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET - 2,
    borderRadius: RADII.control - 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
  },
});
