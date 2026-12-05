import { Feather } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppData } from '../../context/AppDataContext';
import { useTheme } from '../../theme/ThemeContext';
import { MIN_TOUCH_TARGET, RADII, TYPOGRAPHY } from '../../theme/tokens';
import { Badge, Button, TextField } from '../ui';

/**
 * Collapsible backend URL editor for the sign-in screens. On a physical phone
 * the API lives at the laptop's LAN IP, which must be set before signing in.
 */
export function ServerSettingsPanel() {
  const { colors } = useTheme();
  const { apiBaseUrl, backendStatus, setApiBaseUrl, testBackendConnection } = useAppData();
  const [open, setOpen] = useState(backendStatus === 'offline');
  const [urlInput, setUrlInput] = useState(apiBaseUrl);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => setUrlInput(apiBaseUrl), [apiBaseUrl]);
  useEffect(() => {
    if (backendStatus === 'offline') setOpen(true);
  }, [backendStatus]);

  const badge =
    backendStatus === 'connected'
      ? { variant: 'low' as const, icon: 'check-circle' as const, label: 'Server online' }
      : backendStatus === 'checking'
        ? { variant: 'neutral' as const, icon: 'loader' as const, label: 'Checking…' }
        : { variant: 'moderate' as const, icon: 'wifi-off' as const, label: 'Server offline' };

  const save = async () => {
    const trimmed = urlInput.trim();
    if (!/^https?:\/\/.+/.test(trimmed)) {
      setError('Enter a full URL, e.g. http://192.168.0.106:8000/api/v1');
      return;
    }
    setError(null);
    setTesting(true);
    try {
      await setApiBaseUrl(trimmed);
      const ok = await testBackendConnection(trimmed);
      if (!ok) setError('No response. Make sure the backend is running on the same Wi-Fi.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <View style={[styles.wrap, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Server settings"
        onPress={() => setOpen((v) => !v)}
        style={styles.header}
      >
        <Feather name="server" size={16} color={colors.textSecondary} />
        <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary, flex: 1 }]}>Server</Text>
        <Badge variant={badge.variant} icon={badge.icon} label={badge.label} />
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </Pressable>

      {open ? (
        <View style={styles.body}>
          <TextField
            label="Backend API URL"
            icon="link"
            value={urlInput}
            onChangeText={(t) => {
              setUrlInput(t);
              setError(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="http://192.168.0.106:8000/api/v1"
            error={error}
            hint="Use your computer's LAN IP on a phone; 127.0.0.1 works in the web browser."
          />
          <Button
            label="Save & Test Connection"
            icon="refresh-cw"
            variant="outline"
            onPress={save}
            loading={testing}
            fullWidth
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderRadius: RADII.card,
    overflow: 'hidden',
  },
  header: {
    minHeight: MIN_TOUCH_TARGET + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  body: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 12,
  },
});
