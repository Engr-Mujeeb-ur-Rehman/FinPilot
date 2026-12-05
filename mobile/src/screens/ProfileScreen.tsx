import { Feather } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Badge,
  Button,
  Card,
  FormAlert,
  MetricRow,
  SectionHeader,
  SegmentedControl,
  TextField,
} from '../components/ui';
import { useAppData } from '../context/AppDataContext';
import { describeAuthError, useAuth } from '../context/AuthContext';
import { RootTabParamList } from '../navigation/types';
import { useTheme } from '../theme/ThemeContext';
import {
  FONT_FAMILIES,
  RADII,
  SPACING,
  TABULAR_NUMS,
  TYPOGRAPHY,
  ThemeMode,
} from '../theme/tokens';
import { RiskTolerance } from '../types/finpilot';
import {
  formatDateTime,
  initialsFor,
  validateFullName,
  validateNewPassword,
} from '../utils/validation';

type ProfileNav = BottomTabNavigationProp<RootTabParamList, 'ProfileTab'>;

const RISK_DESCRIPTIONS: Record<RiskTolerance, string> = {
  conservative:
    'Prioritizes capital stability with stricter single-asset concentration caps (30% target cap) and lower historical volatility targets.',
  moderate:
    'Balances diversification and growth exposure with a 40% single-asset cap during constrained minimum-variance optimization.',
  aggressive:
    'Allows higher single-asset concentration (up to 60% cap) while still flagging elevated historical volatility and downside risk.',
};

export function ProfileScreen() {
  const navigation = useNavigation<ProfileNav>();
  const { colors, mode, resolvedTheme, setMode } = useTheme();
  const {
    apiBaseUrl,
    backendStatus,
    backendMode,
    riskTolerance,
    setApiBaseUrl,
    testBackendConnection,
    setRiskTolerance,
    resetDemoData,
  } = useAppData();
  const { user, isAdmin, updateProfile, changePassword, signOut } = useAuth();

  // Server connection state
  const [urlInput, setUrlInput] = useState(apiBaseUrl);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [connectionNote, setConnectionNote] = useState<string | null>(null);

  // Demo reset state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetCompleteNote, setResetCompleteNote] = useState(false);

  // Account edit name modal
  const [editNameOpen, setEditNameOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(user?.full_name ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);

  // Change password modal
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordFormError, setPasswordFormError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  // Account feedback banner + sign-out state
  const [accountFeedback, setAccountFeedback] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setUrlInput(apiBaseUrl);
  }, [apiBaseUrl]);

  useEffect(() => {
    if (user?.full_name) setNameDraft(user.full_name);
  }, [user?.full_name]);

  const handleSaveName = async () => {
    const err = validateFullName(nameDraft);
    if (err) {
      setNameError(err);
      return;
    }
    setNameError(null);
    setSavingName(true);
    try {
      await updateProfile(nameDraft);
      setEditNameOpen(false);
      setAccountFeedback('Display name updated.');
    } catch (e) {
      setNameError(describeAuthError(e));
    } finally {
      setSavingName(false);
    }
  };

  const handleSavePassword = async () => {
    if (!currentPassword) {
      setPasswordFormError('Enter your current password.');
      return;
    }
    const nextErr = validateNewPassword(newPassword);
    if (nextErr) {
      setPasswordFormError(nextErr);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordFormError('New passwords do not match.');
      return;
    }
    setPasswordFormError(null);
    setSavingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setAccountFeedback('Password updated. Other signed-in sessions were revoked.');
    } catch (e) {
      setPasswordFormError(describeAuthError(e));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  const handleTestConnection = async () => {
    const trimmed = urlInput.trim();
    if (!/^https?:\/\/.+/.test(trimmed)) {
      setUrlError('Enter a valid http:// or https:// LAN URL (e.g., http://192.168.0.106:8000/api/v1).');
      return;
    }
    setUrlError(null);
    setConnectionNote(null);
    setTesting(true);
    try {
      await setApiBaseUrl(trimmed);
      const ok = await testBackendConnection(trimmed);
      setConnectionNote(
        ok
          ? 'Connected to FastAPI backend health endpoint.'
          : 'No response from server. Verify FastAPI is running on the same Wi-Fi LAN.',
      );
    } finally {
      setTesting(false);
    }
  };

  const statusBadge =
    backendStatus === 'connected'
      ? { variant: 'low' as const, icon: 'check-circle' as const, label: '● Connected' }
      : backendStatus === 'checking'
        ? { variant: 'neutral' as const, icon: 'loader' as const, label: 'Checking…' }
        : { variant: 'moderate' as const, icon: 'wifi-off' as const, label: '● Offline' };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.titleBlock}>
          <Text style={[TYPOGRAPHY.screenTitle, { color: colors.textPrimary }]}>
            Account & Settings
          </Text>
          <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 2 }]}>
            Signed-in identity, security, risk profile & backend connection
          </Text>
        </View>

        {accountFeedback ? <FormAlert variant="success" message={accountFeedback} /> : null}

        {/* 0. Signed-in Account Panel */}
        {user ? (
          <Card style={styles.accountCard}>
            <View style={styles.accountHeader}>
              <View
                style={[
                  styles.avatar,
                  {
                    backgroundColor: isAdmin ? colors.accentSoft : colors.surfaceSubtle,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.avatarText,
                    { color: isAdmin ? colors.accent : colors.textPrimary },
                  ]}
                >
                  {initialsFor(user.full_name)}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
                  {user.full_name}
                </Text>
                <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary, marginTop: 2 }]}>
                  {user.email}
                </Text>
                <View style={styles.roleBadgeRow}>
                  <Badge
                    variant={isAdmin ? 'accent' : 'neutral'}
                    icon={isAdmin ? 'shield' : 'user'}
                    label={isAdmin ? 'Administrator' : 'Member'}
                  />
                  <Badge variant="low" icon="check-circle" label="Authenticated" />
                </View>
              </View>
            </View>

            <View style={{ marginTop: 4 }}>
              <MetricRow label="Member Since" value={formatDateTime(user.created_at)} divider />
              <MetricRow label="Last Sign-In" value={formatDateTime(user.last_login_at)} />
            </View>

            {isAdmin ? (
              <Button
                label="Open Admin Panel"
                icon="shield"
                variant="primary"
                onPress={() => navigation.navigate('AdminTab')}
                fullWidth
              />
            ) : null}

            <View style={styles.accountActionsRow}>
              <Button
                label="Edit Name"
                icon="edit-2"
                variant="secondary"
                onPress={() => {
                  setAccountFeedback(null);
                  setNameDraft(user.full_name);
                  setNameError(null);
                  setEditNameOpen(true);
                }}
                style={{ flex: 1 }}
              />
              <Button
                label="Password"
                icon="lock"
                variant="secondary"
                onPress={() => {
                  setAccountFeedback(null);
                  setCurrentPassword('');
                  setNewPassword('');
                  setConfirmNewPassword('');
                  setPasswordFormError(null);
                  setPasswordModalOpen(true);
                }}
                style={{ flex: 1 }}
              />
            </View>

            <Button
              label="Sign Out"
              icon="log-out"
              variant="danger"
              onPress={handleSignOut}
              loading={signingOut}
              fullWidth
            />
          </Card>
        ) : null}

        {/* 1. Appearance Selector */}
        <Card>
          <SectionHeader
            title="Appearance"
            metadata={`Active: ${resolvedTheme === 'dark' ? 'Dark' : 'Light'}`}
          />
          <SegmentedControl<ThemeMode>
            value={mode}
            onChange={setMode}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
          <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 10 }]}>
            Light uses Warm Editorial neutral surfaces; Dark uses Graphite & Sage.
          </Text>
        </Card>

        {/* 2. Risk Tolerance Selector */}
        <Card>
          <SectionHeader title="Risk Tolerance" subtitle="Synced with your personal account" />
          <SegmentedControl<RiskTolerance>
            value={riskTolerance}
            onChange={(next) => {
              setRiskTolerance(next);
            }}
            options={[
              { value: 'conservative', label: 'Conservative' },
              { value: 'moderate', label: 'Moderate' },
              { value: 'aggressive', label: 'Aggressive' },
            ]}
          />
          <View
            style={[
              styles.descriptionBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
              {RISK_DESCRIPTIONS[riskTolerance]}
            </Text>
          </View>
        </Card>

        {/* 3. Backend Connection Card */}
        <Card>
          <View style={styles.connectionHeader}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
                Backend Connection
              </Text>
              <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 2 }]}>
                LAN FastAPI base URL (Android Expo Go)
              </Text>
            </View>
            <Badge
              variant={statusBadge.variant}
              icon={statusBadge.icon}
              label={statusBadge.label}
            />
          </View>

          <TextInput
            value={urlInput}
            onChangeText={(t) => {
              setUrlInput(t);
              setUrlError(null);
            }}
            placeholder="http://192.168.0.106:8000/api/v1"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            accessibilityLabel="LAN FastAPI Base URL"
            style={[
              TYPOGRAPHY.body,
              TABULAR_NUMS,
              styles.urlInput,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: urlError ? colors.riskHighText : colors.border,
                color: colors.textPrimary,
              },
            ]}
          />

          {urlError ? (
            <View style={styles.inlineRow}>
              <Feather name="alert-circle" size={14} color={colors.riskHighText} />
              <Text style={[TYPOGRAPHY.metadata, { color: colors.riskHighText, flex: 1 }]}>
                {urlError}
              </Text>
            </View>
          ) : null}

          <Button
            label="Test Connection"
            icon="refresh-cw"
            variant="primary"
            onPress={handleTestConnection}
            loading={testing}
            fullWidth
            style={{ marginTop: 12 }}
          />

          {connectionNote ? (
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary, marginTop: 10 }]}>
              {connectionNote}
            </Text>
          ) : null}

          {backendMode ? (
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 6 }]}>
              Server mode: {backendMode}
            </Text>
          ) : null}
        </Card>

        {/* 4. Demo Data Controls */}
        <Card>
          <SectionHeader
            title="Demo Data Controls"
            subtitle="Restore seeded holdings, saved predictions, and Moderate profile"
          />

          <Button
            label="Reset Demo Data"
            icon="rotate-ccw"
            variant="outline"
            onPress={() => {
              setResetCompleteNote(false);
              setResetModalOpen(true);
            }}
            fullWidth
          />

          {resetCompleteNote ? (
            <View style={styles.inlineRow}>
              <Feather name="check-circle" size={14} color={colors.riskLowText} />
              <Text style={[TYPOGRAPHY.metadata, { color: colors.riskLowText, flex: 1 }]}>
                Local demo portfolio and prediction snapshots have been restored.
              </Text>
            </View>
          ) : null}
        </Card>

        {/* 5. About & Disclaimer Card */}
        <Card>
          <SectionHeader title="About & Educational Disclaimer" />

          <MetricRow label="Application" value="FinPilot" divider />
          <MetricRow label="Version" value="0.2.0 (Auth & RBAC)" divider />
          <MetricRow
            label="Market Data Provenance"
            value="yfinance (Delayed / Historical)"
            divider
          />
          <MetricRow label="Platform Target" value="Android-first · Expo & Web" />

          <View
            style={[
              styles.disclaimerBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}
          >
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary, lineHeight: 18 }]}>
              FinPilot is an educational financial decision-support and portfolio risk-analysis
              application. It is not a brokerage, does not execute orders, and does not provide
              personalized financial, tax, or investment advice. Historical OHLCV series are sourced
              from delayed/completed trading sessions (`yfinance`), directional scores are
              uncalibrated model outputs, and portfolio optimization weights rely on historical
              covariance estimates that do not guarantee future risk reduction.
            </Text>
          </View>
        </Card>
      </ScrollView>

      {/* Edit Display Name Modal */}
      <Modal
        visible={editNameOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setEditNameOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
              Edit Display Name
            </Text>
            <View style={{ marginTop: 12 }}>
              <TextField
                label="Full Name"
                icon="user"
                value={nameDraft}
                onChangeText={(t) => {
                  setNameDraft(t);
                  if (nameError) setNameError(null);
                }}
                autoCapitalize="words"
                error={nameError}
              />
            </View>
            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={() => setEditNameOpen(false)}
                disabled={savingName}
                style={{ flex: 1 }}
              />
              <Button
                label="Save"
                variant="primary"
                onPress={handleSaveName}
                loading={savingName}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>

      {/* Change Password Modal */}
      <Modal
        visible={passwordModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPasswordModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
              Change Password
            </Text>
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 4 }]}>
              At least 8 characters including a letter and a number.
            </Text>

            <View style={styles.modalFields}>
              {passwordFormError ? (
                <FormAlert variant="error" message={passwordFormError} />
              ) : null}
              <TextField
                label="Current Password"
                icon="lock"
                password
                value={currentPassword}
                onChangeText={(t) => {
                  setCurrentPassword(t);
                  if (passwordFormError) setPasswordFormError(null);
                }}
                autoCapitalize="none"
              />
              <TextField
                label="New Password"
                icon="key"
                password
                value={newPassword}
                onChangeText={(t) => {
                  setNewPassword(t);
                  if (passwordFormError) setPasswordFormError(null);
                }}
                autoCapitalize="none"
              />
              <TextField
                label="Confirm New Password"
                icon="check-square"
                password
                value={confirmNewPassword}
                onChangeText={(t) => {
                  setConfirmNewPassword(t);
                  if (passwordFormError) setPasswordFormError(null);
                }}
                autoCapitalize="none"
              />
            </View>

            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={() => setPasswordModalOpen(false)}
                disabled={savingPassword}
                style={{ flex: 1 }}
              />
              <Button
                label="Update Password"
                variant="primary"
                onPress={handleSavePassword}
                loading={savingPassword}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>

      {/* Reset Demo Data Confirmation Modal */}
      <Modal
        visible={resetModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setResetModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
              Reset Demo Data?
            </Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: 8 }]}>
              This will restore the default practice holdings, sample prediction snapshots, and
              Moderate risk tolerance. Your signed-in account, theme, and LAN API URL will be kept.
            </Text>
            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={() => setResetModalOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                label="Reset"
                variant="danger"
                onPress={async () => {
                  await resetDemoData();
                  setResetModalOpen(false);
                  setResetCompleteNote(true);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.screenHorizontal,
    paddingTop: 12,
    paddingBottom: 28,
    gap: SPACING.cardGap,
  },
  titleBlock: {
    marginBottom: 2,
  },
  accountCard: {
    gap: 12,
  },
  accountHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: FONT_FAMILIES.bold,
    fontSize: 18,
    fontWeight: '700',
  },
  roleBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  accountActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  descriptionBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: RADII.control,
    borderWidth: 1,
  },
  connectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  urlInput: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 14,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  disclaimerBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: RADII.control,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(9, 9, 11, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  modalFields: {
    marginTop: 12,
    gap: 12,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
});
