import { Feather } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConcentrationBar, RiskGauge } from '../components/risk';
import {
  Badge,
  Button,
  Card,
  DisclaimerBanner,
  OfflineBanner,
  SectionHeader,
  StateView,
} from '../components/ui';
import { useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';
import { SAMPLE_AS_OF_SESSION } from '../data/sampleData';
import { RootTabParamList } from '../navigation/types';
import { useTheme } from '../theme/ThemeContext';
import {
  FONT_FAMILIES,
  MIN_TOUCH_TARGET,
  RADII,
  SPACING,
  TABULAR_NUMS,
  TYPOGRAPHY,
} from '../theme/tokens';
import {
  formatPercent,
  getRiskMaxWeightCap,
  optimizePortfolioLongOnly,
} from '../utils/finance';

type HomeNav = BottomTabNavigationProp<RootTabParamList, 'HomeTab'>;

const RISK_LABEL: Record<string, string> = {
  conservative: 'Conservative',
  moderate: 'Moderate',
  aggressive: 'Aggressive',
};

export function HomeScreen() {
  const navigation = useNavigation<HomeNav>();
  const { colors, isDark, toggleQuickTheme } = useTheme();
  const { user, isAdmin } = useAuth();
  const {
    hydrated,
    backendStatus,
    riskTolerance,
    holdings,
    predictions,
    portfolioRisk,
    barsCache,
    testBackendConnection,
  } = useAppData();

  const recentPredictions = predictions.slice(0, 4);
  const weightCap = getRiskMaxWeightCap(riskTolerance, Math.max(holdings.length, 1));

  // Lightweight live diagnostic preview comparing current risk vs constrained min-variance risk
  const diagnosticSummary = useMemo(() => {
    if (holdings.length === 0) {
      return 'Add portfolio positions to evaluate annualized volatility and concentration exposure.';
    }
    const topHolding = [...portfolioRisk.holdings_weights].sort((a, b) => b.weight - a.weight)[0];
    const opt = optimizePortfolioLongOnly(
      holdings,
      barsCache,
      riskTolerance,
      portfolioRisk.as_of_session || SAMPLE_AS_OF_SESSION,
    );
    const volDelta =
      opt.status === 'optimal'
        ? Math.max(0, opt.current_volatility - opt.suggested_volatility)
        : 0;

    if (holdings.length === 1) {
      return `100% concentrated in ${topHolding?.ticker}. Add additional uncorrelated assets to enable variance reduction.`;
    }
    if (topHolding && topHolding.weight > weightCap) {
      return `${topHolding.ticker} (${formatPercent(topHolding.weight, 1)}) exceeds your ${RISK_LABEL[riskTolerance]} single-asset cap (${formatPercent(weightCap, 0)}). Rebalancing could reduce historical volatility by ~${formatPercent(volDelta, 1)}.`;
    }
    if (volDelta >= 0.005) {
      return `Constrained optimization suggests lowering annualized volatility from ${formatPercent(opt.current_volatility, 1)} to ${formatPercent(opt.suggested_volatility, 1)} based on historical covariance.`;
    }
    return `Current allocation across ${holdings.length} holdings is near the constrained minimum-variance frontier for your ${RISK_LABEL[riskTolerance]} profile.`;
  }, [barsCache, holdings, portfolioRisk, riskTolerance, weightCap]);

  const concentrationVariant =
    portfolioRisk.concentration_level === 'high'
      ? 'high'
      : portfolioRisk.concentration_level === 'moderate'
        ? 'moderate'
        : 'low';

  const concentrationIcon =
    portfolioRisk.concentration_level === 'high'
      ? 'alert-triangle'
      : portfolioRisk.concentration_level === 'moderate'
        ? 'alert-circle'
        : 'check-circle';

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Header Bar */}
        <View style={styles.headerRow}>
          <View style={styles.brandBlock}>
            <Text style={[TYPOGRAPHY.screenTitle, { color: colors.textPrimary }]}>
              FinPilot
            </Text>
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
              {user
                ? `Welcome, ${user.full_name}${isAdmin ? ' · Administrator' : ''}`
                : 'Portfolio Risk Analyzer & Decision Support'}
            </Text>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Risk profile: ${RISK_LABEL[riskTolerance]}. Open Profile settings.`}
              onPress={() => navigation.navigate('ProfileTab')}
              style={({ pressed }) => [
                styles.riskPill,
                {
                  backgroundColor: colors.accentSoft,
                  borderColor: colors.border,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Feather name="shield" size={14} color={colors.accent} style={styles.riskIcon} />
              <Text style={[styles.riskPillText, { color: colors.accent }]}>
                {RISK_LABEL[riskTolerance]}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              onPress={toggleQuickTheme}
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Feather
                name={isDark ? 'sun' : 'moon'}
                size={18}
                color={colors.textPrimary}
              />
            </Pressable>
          </View>
        </View>

        {/* 2. Conditional Offline / Sample Banner */}
        <OfflineBanner
          visible={backendStatus === 'offline'}
          onRetry={() => {
            testBackendConnection();
          }}
        />

        {!hydrated ? (
          <StateView kind="loading" skeletonCount={3} />
        ) : (
          <>
            {/* 3. HERO: Portfolio Risk Analyzer Cockpit */}
            <Card>
              <View style={styles.cockpitTopRow}>
                <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
                  Portfolio Risk Summary
                </Text>
                <Badge
                  variant={holdings.length > 0 ? concentrationVariant : 'neutral'}
                  icon={holdings.length > 0 ? concentrationIcon : 'layers'}
                  label={portfolioRisk.concentration_label}
                />
              </View>

              <RiskGauge
                annualizedVolatility={portfolioRisk.annualized_volatility}
                riskTolerance={riskTolerance}
                title={`Portfolio Volatility · ${holdings.length} ${holdings.length === 1 ? 'asset' : 'assets'}`}
                empty={holdings.length === 0}
              />

              {holdings.length > 0 ? (
                <View style={[styles.concentrationSection, { borderTopColor: colors.border }]}>
                  <ConcentrationBar
                    segments={portfolioRisk.holdings_weights.map((h) => ({
                      ticker: h.ticker,
                      weight: h.weight,
                    }))}
                    capThreshold={weightCap}
                  />
                </View>
              ) : null}

              {/* Plain-English Diagnostic Callout */}
              <View
                style={[
                  styles.diagnosticBox,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                ]}
              >
                <Feather
                  name="activity"
                  size={15}
                  color={colors.accent}
                  style={{ marginTop: 2 }}
                />
                <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, flex: 1 }]}>
                  {diagnosticSummary}
                </Text>
              </View>

              <View style={styles.cockpitActions}>
                <Button
                  label="Analyze & Optimize Risk"
                  icon="sliders"
                  variant="primary"
                  onPress={() =>
                    navigation.navigate('PortfolioTab', { screen: 'PortfolioHome' })
                  }
                  fullWidth
                />
              </View>

              <Text
                style={[
                  TYPOGRAPHY.metadata,
                  TABULAR_NUMS,
                  { color: colors.textMuted, marginTop: 10 },
                ]}
              >
                Based on {portfolioRisk.lookback_sessions} completed daily sessions · As of {portfolioRisk.as_of_session}
              </Text>
            </Card>

            {/* 4. Quick Asset Risk Lookup Trigger */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Screen an asset's risk profile, volatility, and SHAP drivers"
              onPress={() =>
                navigation.navigate('MarketsTab', { screen: 'MarketsHome' })
              }
              style={({ pressed }) => [
                styles.lookupTrigger,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={[styles.lookupIconWrap, { backgroundColor: colors.surfaceSubtle }]}>
                <Feather name="search" size={16} color={colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
                  Inspect Single-Asset Risk Profile
                </Text>
                <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 1 }]}>
                  Volatility, drawdown, uncalibrated score & SHAP drivers
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color={colors.textMuted} />
            </Pressable>

            {/* 5. Recent Saved Model Assessments */}
            <View style={styles.sectionBlock}>
              <SectionHeader
                title="Saved Model Assessments"
                subtitle="Uncalibrated directional snapshots awaiting or past resolution"
                actionLabel="Model Audit"
                onActionPress={() => navigation.navigate('InsightsTab')}
              />

              {recentPredictions.length === 0 ? (
                <StateView
                  kind="empty"
                  title="No saved model assessments"
                  message="Open any stock dossier in Markets and tap Save Prediction Snapshot to log an auditable estimate."
                  actionLabel="Open Risk Screener"
                  onAction={() =>
                    navigation.navigate('MarketsTab', { screen: 'MarketsHome' })
                  }
                />
              ) : (
                <Card style={styles.predictionListCard}>
                  {recentPredictions.map((pred, idx) => {
                    const isLast = idx === recentPredictions.length - 1;
                    const upPct = Math.round(pred.probability_up * 100);
                    const isPending = pred.outcome_status === 'pending';
                    const isCorrect = pred.outcome_status === 'correct';
                    const statusVariant = isPending ? 'neutral' : isCorrect ? 'low' : 'high';
                    const statusIcon = isPending ? 'clock' : isCorrect ? 'check' : 'x';
                    const statusLabel = isPending
                      ? 'Pending'
                      : isCorrect
                        ? 'Resolved ✓'
                        : 'Resolved ✕';

                    return (
                      <Pressable
                        key={pred.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${pred.ticker} risk dossier`}
                        onPress={() =>
                          navigation.navigate('MarketsTab', {
                            screen: 'StockDetail',
                            params: { ticker: pred.ticker },
                          })
                        }
                        style={({ pressed }) => [
                          styles.predictionRow,
                          !isLast && {
                            borderBottomWidth: 1,
                            borderBottomColor: colors.border,
                          },
                          pressed && { opacity: 0.78 },
                        ]}
                      >
                        <View style={styles.predictionLeft}>
                          <View style={styles.predictionTitleRow}>
                            <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
                              {pred.ticker}
                            </Text>
                            <Badge
                              variant={pred.direction === 'UP' ? 'low' : 'high'}
                              icon={pred.direction === 'UP' ? 'arrow-up-right' : 'arrow-down-right'}
                              label={`UP ${upPct}% (Uncal.)`}
                              tabular
                              style={styles.inlineBadge}
                            />
                          </View>
                          <Text
                            style={[
                              TYPOGRAPHY.metadata,
                              TABULAR_NUMS,
                              { color: colors.textMuted, marginTop: 4 },
                            ]}
                          >
                            As of {pred.as_of_session} → Target {pred.target_session} · {pred.model_version}
                          </Text>
                        </View>

                        <Badge
                          variant={statusVariant}
                          icon={statusIcon}
                          label={statusLabel}
                        />
                      </Pressable>
                    );
                  })}
                </Card>
              )}
            </View>
          </>
        )}

        {/* 6. Educational Disclaimer Footer */}
        <DisclaimerBanner />
      </ScrollView>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  brandBlock: {
    flex: 1,
    paddingRight: 8,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  riskPill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  riskIcon: {
    marginRight: 6,
  },
  riskPillText: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 13,
    fontWeight: '600',
  },
  iconBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cockpitTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  concentrationSection: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  diagnosticBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: RADII.control,
    padding: 12,
    marginTop: 14,
  },
  cockpitActions: {
    marginTop: 14,
  },
  lookupTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
  },
  lookupIconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBlock: {
    marginTop: 4,
  },
  predictionListCard: {
    paddingVertical: 4,
  },
  predictionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    paddingVertical: 10,
    gap: 10,
  },
  predictionLeft: {
    flex: 1,
  },
  predictionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineBadge: {
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
});
