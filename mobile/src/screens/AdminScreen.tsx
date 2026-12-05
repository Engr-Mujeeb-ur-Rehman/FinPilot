import { Feather } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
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
  SectionHeader,
  SegmentedControl,
  StateView,
} from '../components/ui';
import { useAppData } from '../context/AppDataContext';
import { describeAuthError, useAuth } from '../context/AuthContext';
import {
  deleteAdminUser,
  fetchAdminStats,
  fetchAdminUsers,
  updateAdminUser,
} from '../services/api';
import { useTheme } from '../theme/ThemeContext';
import {
  FONT_FAMILIES,
  MIN_TOUCH_TARGET,
  RADII,
  SPACING,
  TABULAR_NUMS,
  TYPOGRAPHY,
} from '../theme/tokens';
import { AdminStats, AdminUserSummary, UserRole } from '../types/finpilot';
import { formatDateTime, initialsFor } from '../utils/validation';

type RoleFilter = 'all' | UserRole;
type StatusFilter = 'all' | 'active' | 'disabled';

export function AdminScreen() {
  const { colors } = useTheme();
  const { apiBaseUrl } = useAppData();
  const { user: currentUser, isAdmin } = useAuth();

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [busyUserId, setBusyUserId] = useState<number | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserSummary | null>(null);

  const loadDashboard = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      setLoadError(null);
      try {
        const [nextStats, nextUsers] = await Promise.all([
          fetchAdminStats(apiBaseUrl),
          fetchAdminUsers(apiBaseUrl, {
            search: appliedSearch || undefined,
            role: roleFilter === 'all' ? undefined : roleFilter,
            status: statusFilter === 'all' ? undefined : statusFilter,
          }),
        ]);
        setStats(nextStats);
        setUsers(nextUsers);
      } catch (err) {
        setLoadError(describeAuthError(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiBaseUrl, appliedSearch, roleFilter, statusFilter],
  );

  useEffect(() => {
    if (isAdmin) {
      loadDashboard();
    }
  }, [isAdmin, loadDashboard]);

  // Debounce search query slightly so typing stays responsive.
  useEffect(() => {
    const timer = setTimeout(() => {
      setAppliedSearch(searchInput.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const handleToggleRole = async (target: AdminUserSummary) => {
    const nextRole: UserRole = target.role === 'admin' ? 'user' : 'admin';
    setActionFeedback(null);
    setBusyUserId(target.id);
    try {
      await updateAdminUser(apiBaseUrl, target.id, { role: nextRole });
      setActionFeedback({
        variant: 'success',
        message: `${target.full_name} is now ${nextRole === 'admin' ? 'an Administrator' : 'a Standard User'}.`,
      });
      await loadDashboard({ silent: true });
    } catch (err) {
      setActionFeedback({ variant: 'error', message: describeAuthError(err) });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleActive = async (target: AdminUserSummary) => {
    const nextActive = !target.is_active;
    setActionFeedback(null);
    setBusyUserId(target.id);
    try {
      await updateAdminUser(apiBaseUrl, target.id, { is_active: nextActive });
      setActionFeedback({
        variant: 'success',
        message: nextActive
          ? `${target.full_name}'s account has been re-enabled.`
          : `${target.full_name}'s account has been disabled and active sessions were revoked.`,
      });
      await loadDashboard({ silent: true });
    } catch (err) {
      setActionFeedback({ variant: 'error', message: describeAuthError(err) });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setActionFeedback(null);
    setBusyUserId(target.id);
    try {
      await deleteAdminUser(apiBaseUrl, target.id);
      setActionFeedback({
        variant: 'success',
        message: `Deleted account ${target.email} and its associated workspace data.`,
      });
      await loadDashboard({ silent: true });
    } catch (err) {
      setActionFeedback({ variant: 'error', message: describeAuthError(err) });
    } finally {
      setBusyUserId(null);
    }
  };

  if (!isAdmin) {
    return (
      <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
        <View style={styles.centeredPad}>
          <StateView
            kind="error"
            title="Administrator access required"
            message="This panel is restricted to FinPilot administrator accounts."
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadDashboard({ silent: true });
            }}
            tintColor={colors.accent}
          />
        }
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <View style={styles.titleLine}>
              <Text style={[TYPOGRAPHY.screenTitle, { color: colors.textPrimary }]}>
                Admin Panel
              </Text>
              <Badge variant="accent" icon="shield" label="Admin" />
            </View>
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 2 }]}>
              Platform metrics, session oversight & role-based user governance
            </Text>
          </View>
          <Button
            label="Refresh"
            icon="refresh-cw"
            variant="outline"
            onPress={() => {
              setRefreshing(true);
              loadDashboard({ silent: true });
            }}
            loading={refreshing}
          />
        </View>

        {actionFeedback ? (
          <FormAlert variant={actionFeedback.variant} message={actionFeedback.message} />
        ) : null}

        {loading && !stats ? (
          <StateView kind="loading" skeletonCount={3} />
        ) : loadError && !stats ? (
          <StateView
            kind="error"
            title="Could not load admin dashboard"
            message={loadError}
            actionLabel="Retry"
            onAction={() => loadDashboard()}
          />
        ) : (
          <>
            {/* 1. Platform Overview KPIs */}
            {stats ? (
              <Card>
                <SectionHeader
                  title="Platform Overview"
                  metadata={`Updated ${formatDateTime(stats.generated_at)}`}
                />
                <View style={styles.kpiGrid}>
                  <KpiTile
                    label="Total Users"
                    value={String(stats.total_users)}
                    sub={`${stats.new_users_7d} joined (7d)`}
                    icon="users"
                  />
                  <KpiTile
                    label="Active / Disabled"
                    value={`${stats.active_users} / ${stats.disabled_users}`}
                    sub={`${stats.admin_users} admin${stats.admin_users === 1 ? '' : 's'}`}
                    icon="user-check"
                  />
                  <KpiTile
                    label="Live Sessions"
                    value={String(stats.active_sessions)}
                    sub="Unrevoked JWTs"
                    icon="key"
                  />
                  <KpiTile
                    label="Workspace Data"
                    value={`${stats.total_portfolios}P · ${stats.total_holdings}H`}
                    sub={`${stats.total_predictions} saved predictions`}
                    icon="database"
                  />
                </View>
              </Card>
            ) : null}

            {/* 2. Search & Filters */}
            <Card>
              <SectionHeader
                title="User Directory"
                metadata={`${users.length} account${users.length === 1 ? '' : 's'}`}
              />

              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                ]}
              >
                <Feather name="search" size={16} color={colors.textMuted} />
                <TextInput
                  value={searchInput}
                  onChangeText={setSearchInput}
                  placeholder="Search by name or email…"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel="Search users"
                  style={[TYPOGRAPHY.body, styles.searchInput, { color: colors.textPrimary }]}
                />
                {searchInput.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    onPress={() => setSearchInput('')}
                    hitSlop={8}
                  >
                    <Feather name="x-circle" size={16} color={colors.textMuted} />
                  </Pressable>
                ) : null}
              </View>

              <Text style={[TYPOGRAPHY.metadata, styles.filterLabel, { color: colors.textMuted }]}>
                Role Filter
              </Text>
              <SegmentedControl<RoleFilter>
                value={roleFilter}
                onChange={setRoleFilter}
                options={[
                  { value: 'all', label: 'All Roles' },
                  { value: 'user', label: 'Users' },
                  { value: 'admin', label: 'Admins' },
                ]}
              />

              <Text style={[TYPOGRAPHY.metadata, styles.filterLabel, { color: colors.textMuted }]}>
                Account Status
              </Text>
              <SegmentedControl<StatusFilter>
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'all', label: 'All Statuses' },
                  { value: 'active', label: 'Active' },
                  { value: 'disabled', label: 'Disabled' },
                ]}
              />
            </Card>

            {/* 3. User Cards */}
            {users.length === 0 ? (
              <StateView
                kind="empty"
                title="No matching accounts"
                message="Try clearing your search query or switching the role/status filter."
                actionLabel="Reset Filters"
                onAction={() => {
                  setSearchInput('');
                  setAppliedSearch('');
                  setRoleFilter('all');
                  setStatusFilter('all');
                }}
              />
            ) : (
              users.map((item) => {
                const isSelf = currentUser?.id === item.id;
                const busy = busyUserId === item.id;

                return (
                  <Card key={item.id} style={styles.userCard}>
                    <View style={styles.userTopRow}>
                      <View
                        style={[
                          styles.avatar,
                          {
                            backgroundColor:
                              item.role === 'admin' ? colors.accentSoft : colors.surfaceSubtle,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.avatarText,
                            {
                              color:
                                item.role === 'admin' ? colors.accent : colors.textPrimary,
                            },
                          ]}
                        >
                          {initialsFor(item.full_name)}
                        </Text>
                      </View>

                      <View style={{ flex: 1 }}>
                        <View style={styles.nameLine}>
                          <Text
                            numberOfLines={1}
                            style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}
                          >
                            {item.full_name}
                          </Text>
                          {isSelf ? (
                            <Badge variant="neutral" icon="user" label="You" />
                          ) : null}
                        </View>
                        <Text
                          numberOfLines={1}
                          style={[TYPOGRAPHY.metadata, { color: colors.textSecondary, marginTop: 2 }]}
                        >
                          {item.email}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.badgeRow}>
                      <Badge
                        variant={item.role === 'admin' ? 'accent' : 'neutral'}
                        icon={item.role === 'admin' ? 'shield' : 'user'}
                        label={item.role === 'admin' ? 'Administrator' : 'Standard User'}
                      />
                      <Badge
                        variant={item.is_active ? 'low' : 'high'}
                        icon={item.is_active ? 'check-circle' : 'slash'}
                        label={item.is_active ? 'Active' : 'Disabled'}
                      />
                      <Badge
                        variant="neutral"
                        icon="activity"
                        label={`${item.active_sessions} session${item.active_sessions === 1 ? '' : 's'}`}
                        tabular
                      />
                    </View>

                    <View
                      style={[
                        styles.metaBox,
                        { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                      ]}
                    >
                      <View style={styles.metaStatRow}>
                        <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                          Portfolios / Holdings
                        </Text>
                        <Text
                          style={[
                            TYPOGRAPHY.metadata,
                            TABULAR_NUMS,
                            { color: colors.textPrimary, fontWeight: '600' },
                          ]}
                        >
                          {item.portfolio_count} / {item.holding_count}
                        </Text>
                      </View>
                      <View style={styles.metaStatRow}>
                        <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                          Saved Predictions
                        </Text>
                        <Text
                          style={[
                            TYPOGRAPHY.metadata,
                            TABULAR_NUMS,
                            { color: colors.textPrimary, fontWeight: '600' },
                          ]}
                        >
                          {item.prediction_count}
                        </Text>
                      </View>
                      <View style={styles.metaStatRow}>
                        <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                          Last Sign-In
                        </Text>
                        <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>
                          {formatDateTime(item.last_login_at)}
                        </Text>
                      </View>
                      <View style={styles.metaStatRow}>
                        <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                          Joined
                        </Text>
                        <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>
                          {formatDateTime(item.created_at)}
                        </Text>
                      </View>
                    </View>

                    {isSelf ? (
                      <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                        Self-protection active: your own admin role and active status cannot be
                        revoked from this session.
                      </Text>
                    ) : (
                      <View style={styles.actionRow}>
                        <Button
                          label={item.role === 'admin' ? 'Make User' : 'Make Admin'}
                          icon={item.role === 'admin' ? 'user' : 'shield'}
                          variant="secondary"
                          onPress={() => handleToggleRole(item)}
                          loading={busy}
                          disabled={busy}
                          style={styles.actionBtn}
                        />
                        <Button
                          label={item.is_active ? 'Disable' : 'Enable'}
                          icon={item.is_active ? 'user-x' : 'user-check'}
                          variant="outline"
                          onPress={() => handleToggleActive(item)}
                          disabled={busy}
                          style={styles.actionBtn}
                        />
                        <Button
                          label="Delete"
                          icon="trash-2"
                          variant="danger"
                          onPress={() => setDeleteTarget(item)}
                          disabled={busy}
                        />
                      </View>
                    )}
                  </Card>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* Delete Confirmation Modal */}
      <Modal
        visible={Boolean(deleteTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
              Delete User Account?
            </Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: 8 }]}>
              Permanently remove{' '}
              <Text style={{ fontWeight: '600', color: colors.textPrimary }}>
                {deleteTarget?.full_name}
              </Text>{' '}
              ({deleteTarget?.email}) along with their portfolios, holdings, preferences, and
              sessions? This action cannot be undone.
            </Text>
            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={() => setDeleteTarget(null)}
                style={{ flex: 1 }}
              />
              <Button
                label="Delete Account"
                icon="trash-2"
                variant="danger"
                onPress={handleConfirmDelete}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function KpiTile({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentProps<typeof Feather>['name'];
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.kpiTile,
        { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
      ]}
    >
      <View style={styles.kpiHeader}>
        <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, flex: 1 }]}>{label}</Text>
        <Feather name={icon} size={14} color={colors.accent} />
      </View>
      <Text
        style={[
          TYPOGRAPHY.sectionHeader,
          TABULAR_NUMS,
          styles.kpiValue,
          { color: colors.textPrimary },
        ]}
      >
        {value}
      </Text>
      <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>{sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  centeredPad: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.screenHorizontal,
  },
  scrollContent: {
    paddingHorizontal: SPACING.screenHorizontal,
    paddingTop: 12,
    paddingBottom: 28,
    gap: SPACING.cardGap,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  kpiTile: {
    flexBasis: '47%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: RADII.control,
    padding: 12,
    gap: 4,
  },
  kpiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiValue: {
    fontSize: 20,
    lineHeight: 26,
    fontFamily: FONT_FAMILIES.bold,
    fontWeight: '700',
  },
  searchBox: {
    minHeight: MIN_TOUCH_TARGET + 2,
    borderWidth: 1,
    borderRadius: RADII.control,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    paddingVertical: 8,
  },
  filterLabel: {
    marginTop: 12,
    marginBottom: 6,
  },
  userCard: {
    gap: 12,
  },
  userTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: FONT_FAMILIES.bold,
    fontSize: 15,
    fontWeight: '700',
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaBox: {
    borderWidth: 1,
    borderRadius: RADII.control,
    padding: 10,
    gap: 6,
  },
  metaStatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    minWidth: 110,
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
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
});
