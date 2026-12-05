import { Feather } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Rect } from 'react-native-svg';

import { ConcentrationBar, RiskGauge } from '../components/risk';
import {
  Badge,
  Button,
  Card,
  DisclaimerBanner,
  MetricRow,
  OfflineBanner,
  SectionHeader,
  StateView,
} from '../components/ui';
import { useAppData } from '../context/AppDataContext';
import { SAMPLE_AS_OF_SESSION, SAMPLE_BARS_MAP, generateSampleBars } from '../data/sampleData';
import { PortfolioStackParamList } from '../navigation/types';
import { useTheme } from '../theme/ThemeContext';
import {
  FONT_FAMILIES,
  MIN_TOUCH_TARGET,
  RADII,
  SPACING,
  TABULAR_NUMS,
  TYPOGRAPHY,
} from '../theme/tokens';
import { HoldingItem, PortfolioOptimizationResult } from '../types/finpilot';
import {
  computeAssetRiskStats,
  evaluateVolatilityAgainstProfile,
  formatCurrency,
  formatPercent,
  getRiskMaxWeightCap,
  optimizePortfolioLongOnly,
} from '../utils/finance';

type Props = NativeStackScreenProps<PortfolioStackParamList, 'PortfolioHome'>;

export function PortfolioScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const {
    hydrated,
    backendStatus,
    holdings,
    portfolioRisk,
    barsCache,
    riskTolerance,
    deleteHolding,
    runPortfolioOptimization,
    testBackendConnection,
  } = useAppData();

  const [optimization, setOptimization] = useState<PortfolioOptimizationResult | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<HoldingItem | null>(null);

  useEffect(() => {
    setOptimization(null);
  }, [holdings, riskTolerance]);

  const weightCap = getRiskMaxWeightCap(riskTolerance, Math.max(holdings.length, 1));

  const weightLookup = useMemo(() => {
    const map: Record<string, { weight: number; marketValue: number; lastClose: number }> = {};
    portfolioRisk.holdings_weights.forEach((hw) => {
      map[hw.ticker] = {
        weight: hw.weight,
        marketValue: hw.market_value,
        lastClose: hw.last_close,
      };
    });
    return map;
  }, [portfolioRisk]);

  // Structured Risk Diagnostic Findings shown directly in the Portfolio Risk Analyzer
  const diagnosticFindings = useMemo(() => {
    const items: { tone: 'low' | 'moderate' | 'high'; icon: 'check-circle' | 'alert-circle' | 'alert-triangle'; text: string }[] = [];
    if (holdings.length === 0) return items;

    const volEval = evaluateVolatilityAgainstProfile(
      portfolioRisk.annualized_volatility,
      riskTolerance,
    );
    items.push({
      tone: volEval.status,
      icon:
        volEval.status === 'low'
          ? 'check-circle'
          : volEval.status === 'moderate'
            ? 'alert-circle'
            : 'alert-triangle',
      text:
        volEval.status === 'low'
          ? `Portfolio volatility (${formatPercent(portfolioRisk.annualized_volatility, 1)}) sits within your ${riskTolerance} band (≤${formatPercent(volEval.targetMaxVol, 0)}).`
          : `Portfolio volatility (${formatPercent(portfolioRisk.annualized_volatility, 1)}) exceeds your ${riskTolerance} target band (≤${formatPercent(volEval.targetMaxVol, 0)}).`,
    });

    const sorted = [...portfolioRisk.holdings_weights].sort((a, b) => b.weight - a.weight);
    const largest = sorted[0];
    if (largest) {
      const overCap = largest.weight > weightCap;
      items.push({
        tone: overCap ? 'high' : portfolioRisk.concentration_level,
        icon: overCap ? 'alert-triangle' : 'check-circle',
        text: overCap
          ? `Largest position ${largest.ticker} (${formatPercent(largest.weight, 1)}) exceeds single-asset cap (${formatPercent(weightCap, 0)}).`
          : `Largest single-asset exposure is ${largest.ticker} at ${formatPercent(largest.weight, 1)} (cap ${formatPercent(weightCap, 0)}).`,
      });
    }

    if (holdings.length < 3) {
      items.push({
        tone: 'moderate',
        icon: 'alert-circle',
        text: `Only ${holdings.length} ${holdings.length === 1 ? 'asset' : 'assets'} held — broader sector diversification can lower idiosyncratic risk.`,
      });
    }

    return items;
  }, [holdings.length, portfolioRisk, riskTolerance, weightCap]);

  const handleOptimize = async () => {
    setOptimizing(true);
    try {
      const result = await runPortfolioOptimization();
      setOptimization(result);
    } finally {
      setOptimizing(false);
    }
  };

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

  const suggestedTotalPct = useMemo(() => {
    if (!optimization || optimization.status !== 'optimal') return 0;
    return optimization.suggested_weights.reduce((s, item) => s + item.suggested_weight, 0);
  }, [optimization]);

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titleBlock}>
          <Text style={[TYPOGRAPHY.screenTitle, { color: colors.textPrimary }]}>
            Portfolio Risk Analyzer
          </Text>
          <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 2 }]}>
            Volatility diagnostics, concentration caps & constrained optimization
          </Text>
        </View>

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
            {/* 1. HERO: Portfolio Risk Summary & Diagnostics Card */}
            <Card>
              <View style={styles.cardTopRow}>
                <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
                  Risk Diagnostics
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
                title="Current Annualized Volatility"
                empty={holdings.length === 0}
              />

              {holdings.length > 0 ? (
                <>
                  <View style={[styles.subSection, { borderTopColor: colors.border }]}>
                    <ConcentrationBar
                      segments={portfolioRisk.holdings_weights.map((h) => ({
                        ticker: h.ticker,
                        weight: h.weight,
                      }))}
                      capThreshold={weightCap}
                    />
                  </View>

                  {/* Risk Findings Checklist */}
                  <View style={[styles.findingsList, { borderTopColor: colors.border }]}>
                    {diagnosticFindings.map((finding, idx) => {
                      const iconColor =
                        finding.tone === 'high'
                          ? colors.riskHighText
                          : finding.tone === 'moderate'
                            ? colors.riskModText
                            : colors.riskLowText;
                      return (
                        <View key={idx} style={styles.findingRow}>
                          <Feather
                            name={finding.icon}
                            size={15}
                            color={iconColor}
                            style={{ marginTop: 2 }}
                          />
                          <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, flex: 1 }]}>
                            {finding.text}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {portfolioRisk.diversification_score !== undefined ? (
                <View style={{ marginTop: 10 }}>
                  <MetricRow
                    label="Diversification Score (1 − HHI)"
                    value={formatPercent(portfolioRisk.diversification_score, 1)}
                    divider={Boolean(portfolioRisk.expected_annual_return !== undefined)}
                  />
                  {portfolioRisk.expected_annual_return !== undefined ? (
                    <MetricRow
                      label="Historical Mean Return (Ann.)"
                      value={formatPercent(portfolioRisk.expected_annual_return, 1, true)}
                    />
                  ) : null}
                </View>
              ) : null}

              <Text style={[TYPOGRAPHY.metadata, TABULAR_NUMS, styles.footnote, { color: colors.textMuted }]}>
                Assumptions: {portfolioRisk.lookback_sessions}-session lookback · {portfolioRisk.frequency} · Est. value {formatCurrency(portfolioRisk.total_estimated_value)} (As of {portfolioRisk.as_of_session})
              </Text>
            </Card>

            {/* 1b. Pairwise Return Correlation Matrix (Backend Phase 10) */}
            {portfolioRisk.correlation_matrix &&
            Object.keys(portfolioRisk.correlation_matrix).length >= 2 ? (
              <Card>
                <SectionHeader
                  title="Return Correlation Matrix"
                  subtitle="Overlapping completed daily sessions (1.00 = identical co-movement)"
                />
                {(() => {
                  const syms = Object.keys(portfolioRisk.correlation_matrix);
                  const pairs: { a: string; b: string; corr: number }[] = [];
                  for (let i = 0; i < syms.length; i += 1) {
                    for (let j = i + 1; j < syms.length; j += 1) {
                      const val = portfolioRisk.correlation_matrix[syms[i]]?.[syms[j]];
                      if (typeof val === 'number') {
                        pairs.push({ a: syms[i], b: syms[j], corr: val });
                      }
                    }
                  }
                  return pairs.map((pair, idx) => (
                    <MetricRow
                      key={`${pair.a}-${pair.b}`}
                      label={`${pair.a} ↔ ${pair.b}`}
                      value={pair.corr.toFixed(2)}
                      valueTone={
                        pair.corr >= 0.75 ? 'high' : pair.corr >= 0.45 ? 'moderate' : 'low'
                      }
                      divider={idx < pairs.length - 1}
                    />
                  ));
                })()}
              </Card>
            ) : null}

            {/* 2. Primary Action Row: Optimize Risk & Add Holding */}
            <View style={styles.actionRow}>
              <Button
                label="Optimize Portfolio"
                icon="sliders"
                variant="primary"
                onPress={handleOptimize}
                loading={optimizing}
                disabled={holdings.length === 0 || optimizing}
                style={styles.actionBtn}
              />
              <Button
                label="Add Holding"
                icon="plus"
                variant="outline"
                onPress={() => navigation.navigate('AddHolding')}
                style={styles.actionBtn}
              />
            </View>

            {/* 3. Before vs. After Risk Comparison Card */}
            {optimization ? (
              <Card>
                <SectionHeader
                  title="Before vs. After Risk Comparison"
                  subtitle={`Constrained long-only min-variance · Max single-asset cap ${formatPercent(optimization.max_single_asset_weight_cap, 0)}`}
                />

                {optimization.status === 'infeasible' ? (
                  <View
                    style={[
                      styles.infeasibleBox,
                      {
                        backgroundColor: colors.riskModFill,
                        borderColor: colors.riskModText,
                      },
                    ]}
                  >
                    <Feather name="alert-triangle" size={16} color={colors.riskModText} />
                    <Text style={[TYPOGRAPHY.body, { color: colors.riskModText, flex: 1 }]}>
                      {optimization.reason}
                    </Text>
                  </View>
                ) : (
                  <>
                    {/* Two-column comparison table */}
                    <View
                      style={[
                        styles.tableHeader,
                        { borderBottomColor: colors.border, backgroundColor: colors.surfaceSubtle },
                      ]}
                    >
                      <Text style={[styles.colMetric, TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                        Risk Metric
                      </Text>
                      <Text style={[styles.colVal, TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                        Current
                      </Text>
                      <Text
                        style={[
                          styles.colVal,
                          TYPOGRAPHY.metadata,
                          { color: colors.accent, fontWeight: '600' },
                        ]}
                      >
                        Suggested
                      </Text>
                    </View>

                    <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                      <Text style={[styles.colMetric, TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                        Volatility (Ann.)
                      </Text>
                      <Text
                        style={[
                          styles.colVal,
                          TYPOGRAPHY.bodyStrong,
                          TABULAR_NUMS,
                          { color: colors.textPrimary },
                        ]}
                      >
                        {formatPercent(optimization.current_volatility, 1)}
                      </Text>
                      <Text
                        style={[
                          styles.colVal,
                          TYPOGRAPHY.bodyStrong,
                          TABULAR_NUMS,
                          {
                            color:
                              optimization.suggested_volatility <= optimization.current_volatility
                                ? colors.riskLowText
                                : colors.textPrimary,
                          },
                        ]}
                      >
                        {formatPercent(optimization.suggested_volatility, 1)}
                      </Text>
                    </View>

                    <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                      <Text style={[styles.colMetric, TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                        Max Single-Asset Wt
                      </Text>
                      <Text
                        style={[
                          styles.colVal,
                          TYPOGRAPHY.bodyStrong,
                          TABULAR_NUMS,
                          { color: colors.textPrimary },
                        ]}
                      >
                        {formatPercent(optimization.current_max_weight, 1)}
                      </Text>
                      <Text
                        style={[
                          styles.colVal,
                          TYPOGRAPHY.bodyStrong,
                          TABULAR_NUMS,
                          { color: colors.accent },
                        ]}
                      >
                        {formatPercent(optimization.suggested_max_weight, 1)}
                      </Text>
                    </View>

                    <View style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                      <Text style={[styles.colMetric, TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                        Concentration
                      </Text>
                      <Text
                        style={[
                          styles.colVal,
                          TYPOGRAPHY.metadata,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {optimization.current_concentration}
                      </Text>
                      <Text
                        style={[
                          styles.colVal,
                          TYPOGRAPHY.metadata,
                          { color: colors.accent, fontWeight: '600' },
                        ]}
                      >
                        {optimization.suggested_concentration}
                      </Text>
                    </View>

                    {/* Suggested Long-Only Weight Breakdown summing to 100% */}
                    <View style={styles.weightsSection}>
                      <View style={styles.weightsHeader}>
                        <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
                          Suggested Long-Only Weights
                        </Text>
                        <Text
                          style={[
                            TYPOGRAPHY.metadata,
                            TABULAR_NUMS,
                            { color: colors.textMuted },
                          ]}
                        >
                          Sum: {formatPercent(suggestedTotalPct, 1)}
                        </Text>
                      </View>

                      {optimization.suggested_weights.map((item) => (
                        <View key={item.ticker} style={styles.weightRow}>
                          <View style={styles.weightLabelLine}>
                            <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
                              {item.ticker}
                            </Text>
                            <Text
                              style={[
                                TYPOGRAPHY.metadata,
                                TABULAR_NUMS,
                                { color: colors.textSecondary },
                              ]}
                            >
                              {formatPercent(item.current_weight, 1)} →{' '}
                              <Text style={{ color: colors.accent, fontWeight: '700' }}>
                                {formatPercent(item.suggested_weight, 1)}
                              </Text>
                            </Text>
                          </View>
                          <Svg width="100%" height={10} viewBox="0 0 200 10" preserveAspectRatio="none">
                            <Rect
                              x={0}
                              y={1}
                              width={200}
                              height={8}
                              rx={4}
                              fill={colors.surfaceSubtle}
                            />
                            <Rect
                              x={0}
                              y={1}
                              width={Math.max(4, Math.round(item.suggested_weight * 200))}
                              height={8}
                              rx={4}
                              fill={colors.accent}
                            />
                          </Svg>
                        </View>
                      ))}
                    </View>

                    {/* Mandatory Caveat Footer */}
                    <View
                      style={[
                        styles.caveatBox,
                        { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                      ]}
                    >
                      <Feather name="info" size={14} color={colors.textMuted} style={{ marginTop: 1 }} />
                      <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, flex: 1 }]}>
                        Suggested weights are based on historical covariance estimates and do not guarantee future risk reduction.
                      </Text>
                    </View>
                  </>
                )}
              </Card>
            ) : null}

            {/* 4. Holdings & Risk Weights List */}
            <View style={styles.holdingsSection}>
              <SectionHeader
                title="Position Risk Breakdown"
                subtitle="Weight exposure and standalone volatility per holding"
                metadata={`${holdings.length} ${holdings.length === 1 ? 'asset' : 'assets'}`}
              />

              {holdings.length === 0 ? (
                <StateView
                  kind="empty"
                  title="No holdings yet"
                  message="Add your first equity or ETF position to analyze historical portfolio volatility and concentration."
                  actionLabel="Add Holding"
                  onAction={() => navigation.navigate('AddHolding')}
                />
              ) : (
                holdings.map((holding) => {
                  const stats = weightLookup[holding.ticker];
                  const bars =
                    barsCache[holding.ticker] ??
                    SAMPLE_BARS_MAP[holding.ticker] ??
                    generateSampleBars(holding.ticker, 90);
                  const assetRisk = computeAssetRiskStats(bars);
                  const isOverCap = stats ? stats.weight > weightCap : false;

                  return (
                    <Card key={holding.id} style={styles.holdingCard}>
                      <View style={styles.holdingRow}>
                        <View style={styles.holdingInfo}>
                          <View style={styles.holdingTitleRow}>
                            <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
                              {holding.ticker}
                            </Text>
                            {stats ? (
                              <Badge
                                variant={isOverCap ? 'moderate' : 'neutral'}
                                icon={isOverCap ? 'alert-triangle' : 'pie-chart'}
                                label={`Wt ${formatPercent(stats.weight, 1)}`}
                                tabular
                              />
                            ) : null}
                            <Badge
                              variant={assetRisk.riskTier}
                              icon="activity"
                              label={`Vol ${formatPercent(assetRisk.annualizedVolatility, 1)}`}
                              tabular
                            />
                          </View>

                          <Text
                            style={[
                              TYPOGRAPHY.metadata,
                              TABULAR_NUMS,
                              { color: colors.textSecondary, marginTop: 6 },
                            ]}
                          >
                            {holding.quantity} shares · Avg cost {formatCurrency(holding.average_cost)}
                            {stats ? ` · Est. ${formatCurrency(stats.marketValue)}` : ''}
                          </Text>
                        </View>

                        <View style={styles.holdingActions}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Edit ${holding.ticker} holding`}
                            onPress={() =>
                              navigation.navigate('AddHolding', { holdingId: holding.id })
                            }
                            style={({ pressed }) => [
                              styles.iconActionBtn,
                              {
                                backgroundColor: colors.surfaceSubtle,
                                borderColor: colors.border,
                                opacity: pressed ? 0.75 : 1,
                              },
                            ]}
                          >
                            <Feather name="edit-2" size={16} color={colors.textPrimary} />
                          </Pressable>

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Delete ${holding.ticker} holding`}
                            onPress={() => setConfirmDelete(holding)}
                            style={({ pressed }) => [
                              styles.iconActionBtn,
                              {
                                backgroundColor: colors.riskHighFill,
                                borderColor: colors.border,
                                opacity: pressed ? 0.75 : 1,
                              },
                            ]}
                          >
                            <Feather name="trash-2" size={16} color={colors.riskHighText} />
                          </Pressable>
                        </View>
                      </View>
                    </Card>
                  );
                })
              )}
            </View>
          </>
        )}

        <DisclaimerBanner />
      </ScrollView>

      {/* Delete Holding Confirmation Modal */}
      <Modal
        visible={confirmDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmDelete(null)}
      >
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
              Remove {confirmDelete?.ticker}?
            </Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: 8 }]}>
              This removes {confirmDelete?.ticker} ({confirmDelete?.quantity} shares) from your local practice portfolio and recalculates risk metrics.
            </Text>
            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={() => setConfirmDelete(null)}
                style={{ flex: 1 }}
              />
              <Button
                label="Delete"
                variant="danger"
                onPress={async () => {
                  if (confirmDelete) {
                    await deleteHolding(confirmDelete.id);
                    setConfirmDelete(null);
                  }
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
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  subSection: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  findingsList: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 8,
  },
  findingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  footnote: {
    marginTop: 12,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
  },
  infeasibleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderWidth: 1,
    borderRadius: RADII.control,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderRadius: 6,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  colMetric: {
    flex: 1.4,
  },
  colVal: {
    flex: 1,
    textAlign: 'right',
  },
  weightsSection: {
    marginTop: 14,
    gap: 10,
  },
  weightsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weightRow: {
    gap: 6,
  },
  weightLabelLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  caveatBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.control,
    padding: 10,
    marginTop: 14,
  },
  holdingsSection: {
    gap: SPACING.cardGap,
  },
  holdingCard: {
    paddingVertical: 14,
  },
  holdingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  holdingInfo: {
    flex: 1,
  },
  holdingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  holdingActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconActionBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(9, 9, 11, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    maxWidth: 400,
    width: '100%',
    alignSelf: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
});
