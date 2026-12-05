import { Feather } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
  DisclaimerBanner,
  OfflineBanner,
  SectionHeader,
  StateView,
} from '../components/ui';
import { useAppData } from '../context/AppDataContext';
import {
  SAMPLE_BARS_MAP,
  WATCHLIST_SEEDS,
  generateSampleBars,
  getSampleWatchlist,
} from '../data/sampleData';
import { MarketsStackParamList } from '../navigation/types';
import { ApiRequestError, fetchStockSummary } from '../services/api';
import { useTheme } from '../theme/ThemeContext';
import {
  FONT_FAMILIES,
  MIN_TOUCH_TARGET,
  RADII,
  SPACING,
  TABULAR_NUMS,
  TYPOGRAPHY,
} from '../theme/tokens';
import { StockSummary } from '../types/finpilot';
import {
  AssetRiskStats,
  computeAssetRiskStats,
  evaluateVolatilityAgainstProfile,
  formatCurrency,
  formatPercent,
  validateTickerInput,
} from '../utils/finance';

type Props = NativeStackScreenProps<MarketsStackParamList, 'MarketsHome'>;
type RiskTierFilter = 'all' | 'low' | 'moderate' | 'high';

interface ScreenerItem {
  summary: StockSummary;
  risk: AssetRiskStats;
  uncalibratedUpPct: number;
}

export function MarketsScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { apiBaseUrl, backendStatus, barsCache, riskTolerance, testBackendConnection } =
    useAppData();

  const [query, setQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<RiskTierFilter>('all');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [watchlist, setWatchlist] = useState<StockSummary[]>(() => getSampleWatchlist());
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const loadLiveQuotes = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setLookupError(null);

      try {
        if (backendStatus !== 'connected') {
          setWatchlist(getSampleWatchlist());
          return;
        }
        const seeds = getSampleWatchlist();
        const settled = await Promise.allSettled(
          seeds.slice(0, 4).map((item) => fetchStockSummary(apiBaseUrl, item.ticker)),
        );
        const merged = seeds.map((fallback, idx) => {
          const result = settled[idx];
          if (result && result.status === 'fulfilled') {
            return result.value;
          }
          return fallback;
        });
        setWatchlist(merged);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiBaseUrl, backendStatus],
  );

  useEffect(() => {
    loadLiveQuotes(false);
  }, [loadLiveQuotes]);

  const handleQueryChange = (text: string) => {
    setQuery(text);
    setLookupError(null);
    const trimmed = text.trim();
    if (!trimmed) {
      setValidationError(null);
      return;
    }
    const check = validateTickerInput(trimmed);
    setValidationError(check.valid ? null : check.error ?? 'Invalid ticker format.');
  };

  const handleOpenSearchedTicker = async () => {
    const check = validateTickerInput(query);
    if (!check.valid) {
      setValidationError(check.error ?? 'Enter a valid ticker symbol.');
      return;
    }
    setValidationError(null);
    setLookupError(null);

    const inWatchlist = watchlist.find((w) => w.ticker === check.cleaned);
    if (inWatchlist || backendStatus !== 'connected') {
      navigation.navigate('StockDetail', { ticker: check.cleaned });
      return;
    }

    try {
      setLoading(true);
      const summary = await fetchStockSummary(apiBaseUrl, check.cleaned);
      setWatchlist((prev) => [summary, ...prev.filter((item) => item.ticker !== summary.ticker)]);
      navigation.navigate('StockDetail', { ticker: summary.ticker });
    } catch (err) {
      const msg =
        err instanceof ApiRequestError
          ? err.message
          : `Could not verify ticker ${check.cleaned}.`;
      setLookupError(msg);
    } finally {
      setLoading(false);
    }
  };

  const enrichedList = useMemo<ScreenerItem[]>(() => {
    return watchlist.map((summary) => {
      const bars =
        barsCache[summary.ticker] ??
        SAMPLE_BARS_MAP[summary.ticker] ??
        generateSampleBars(summary.ticker, 90);
      const risk = computeAssetRiskStats(bars);
      const seed = WATCHLIST_SEEDS.find((s) => s.ticker === summary.ticker);
      return {
        summary,
        risk,
        uncalibratedUpPct: Math.round((seed?.probUp ?? 0.52) * 100),
      };
    });
  }, [barsCache, watchlist]);

  const filteredList = useMemo(() => {
    const q = query.trim().toUpperCase();
    return enrichedList.filter((item) => {
      const matchesQuery =
        !q ||
        item.summary.ticker.includes(q) ||
        item.summary.companyName.toUpperCase().includes(q);
      const matchesTier = riskFilter === 'all' || item.risk.riskTier === riskFilter;
      return matchesQuery && matchesTier;
    });
  }, [enrichedList, query, riskFilter]);

  const cleanedValidTicker = useMemo(() => {
    const check = validateTickerInput(query);
    return check.valid ? check.cleaned : null;
  }, [query]);

  const FILTER_OPTIONS: { value: RiskTierFilter; label: string }[] = [
    { value: 'all', label: 'All Risk Tiers' },
    { value: 'low', label: 'Low Vol (<18%)' },
    { value: 'moderate', label: 'Moderate (18–28%)' },
    { value: 'high', label: 'High Vol (>28%)' },
  ];

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadLiveQuotes(true)}
            tintColor={colors.accent}
          />
        }
      >
        <View style={styles.titleBlock}>
          <Text style={[TYPOGRAPHY.screenTitle, { color: colors.textPrimary }]}>
            Asset Risk Screener
          </Text>
          <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 2 }]}>
            Historical volatility, max drawdown & uncalibrated scores · Delayed data
          </Text>
        </View>

        <OfflineBanner
          visible={backendStatus === 'offline'}
          onRetry={() => {
            testBackendConnection();
          }}
        />

        {/* Search Input with Inline Validation & >=44px Clear Button */}
        <View>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: validationError ? colors.riskHighText : colors.border,
              },
            ]}
          >
            <Feather
              name="search"
              size={18}
              color={colors.textMuted}
              style={styles.searchIcon}
            />
            <TextInput
              value={query}
              onChangeText={handleQueryChange}
              onSubmitEditing={handleOpenSearchedTicker}
              placeholder="Lookup ticker risk (e.g., AAPL, JNJ, VOO)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Ticker risk lookup input"
              style={[TYPOGRAPHY.body, styles.input, { color: colors.textPrimary }]}
            />
            {query.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear ticker search"
                onPress={() => {
                  setQuery('');
                  setValidationError(null);
                  setLookupError(null);
                }}
                style={({ pressed }) => [styles.clearBtn, pressed && { opacity: 0.6 }]}
              >
                <Feather name="x" size={18} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          {validationError ? (
            <View style={styles.inlineErrorRow}>
              <Feather name="alert-circle" size={14} color={colors.riskHighText} />
              <Text style={[TYPOGRAPHY.metadata, { color: colors.riskHighText, flex: 1 }]}>
                {validationError}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Risk Tier Filter Pills (>=44px height) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = opt.value === riskFilter;
            return (
              <Pressable
                key={opt.value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setRiskFilter(opt.value)}
                style={({ pressed }) => [
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.accentSoft : colors.surface,
                    borderColor: active ? colors.accent : colors.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? colors.accent : colors.textSecondary },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {lookupError ? (
          <StateView
            kind="error"
            title="Ticker lookup failed"
            message={lookupError}
            actionLabel="Clear Search"
            onAction={() => {
              setQuery('');
              setLookupError(null);
            }}
          />
        ) : null}

        {loading ? (
          <StateView kind="loading" skeletonCount={4} />
        ) : validationError ? (
          <StateView
            kind="error"
            title="Invalid ticker format"
            message="Use 1 to 5 uppercase alphabetic letters such as AAPL, MSFT, or VOO."
          />
        ) : filteredList.length === 0 ? (
          <StateView
            kind="empty"
            title={
              query.trim()
                ? `No match for "${query.trim().toUpperCase()}"`
                : 'No assets in this volatility tier'
            }
            message={
              cleanedValidTicker
                ? `You can inspect ${cleanedValidTicker}'s historical volatility and model drivers directly.`
                : 'Adjust the risk tier filter or search another US equity symbol.'
            }
            actionLabel={cleanedValidTicker ? `Analyze ${cleanedValidTicker}` : 'Show All Tiers'}
            onAction={() => {
              if (cleanedValidTicker) {
                handleOpenSearchedTicker();
              } else {
                setRiskFilter('all');
                setQuery('');
              }
            }}
          />
        ) : (
          <View style={styles.listSection}>
            <SectionHeader
              title="Monitored Universe"
              subtitle={`Evaluated against your ${riskTolerance} risk profile`}
              metadata={`${filteredList.length} symbols`}
            />

            {filteredList.map(({ summary, risk, uncalibratedUpPct }) => {
              const profileEval = evaluateVolatilityAgainstProfile(
                risk.annualizedVolatility,
                riskTolerance,
              );
              const tierIcon =
                risk.riskTier === 'low'
                  ? 'shield'
                  : risk.riskTier === 'moderate'
                    ? 'alert-circle'
                    : 'alert-triangle';

              return (
                <Card
                  key={summary.ticker}
                  onPress={() => navigation.navigate('StockDetail', { ticker: summary.ticker })}
                  accessibilityLabel={`Inspect ${summary.ticker} risk profile`}
                  style={styles.assetCard}
                >
                  {/* Top identity + Risk Tier Badge */}
                  <View style={styles.assetTop}>
                    <View style={styles.identityCol}>
                      <View style={styles.tickerLine}>
                        <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
                          {summary.ticker}
                        </Text>
                        <Badge
                          variant={risk.riskTier}
                          icon={tierIcon}
                          label={risk.riskTierLabel}
                        />
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: 2 }]}
                      >
                        {summary.companyName}
                      </Text>
                    </View>
                    <Feather name="chevron-right" size={18} color={colors.textMuted} />
                  </View>

                  {/* Risk-First 3-Metric Strip */}
                  <View
                    style={[
                      styles.riskStrip,
                      { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.riskCell}>
                      <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                        Ann. Volatility
                      </Text>
                      <Text
                        style={[
                          styles.riskMetricVal,
                          TABULAR_NUMS,
                          {
                            color:
                              profileEval.status === 'high'
                                ? colors.riskHighText
                                : profileEval.status === 'moderate'
                                  ? colors.riskModText
                                  : colors.textPrimary,
                          },
                        ]}
                      >
                        {formatPercent(risk.annualizedVolatility, 1)}
                      </Text>
                    </View>

                    <View style={[styles.vDivider, { backgroundColor: colors.border }]} />

                    <View style={styles.riskCell}>
                      <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                        90d Drawdown
                      </Text>
                      <Text
                        style={[
                          styles.riskMetricVal,
                          TABULAR_NUMS,
                          { color: colors.textPrimary },
                        ]}
                      >
                        −{formatPercent(risk.maxDrawdown, 1)}
                      </Text>
                    </View>

                    <View style={[styles.vDivider, { backgroundColor: colors.border }]} />

                    <View style={styles.riskCell}>
                      <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                        Uncal. UP
                      </Text>
                      <Text
                        style={[
                          styles.riskMetricVal,
                          TABULAR_NUMS,
                          { color: colors.textPrimary },
                        ]}
                      >
                        {uncalibratedUpPct}%
                      </Text>
                    </View>
                  </View>

                  {/* Secondary Reference Footer (Delayed Close + As-Of Timestamp) */}
                  <View style={styles.metaBar}>
                    <View style={styles.timestampRow}>
                      <Feather
                        name="clock"
                        size={12}
                        color={summary.isStale ? colors.riskModText : colors.textMuted}
                      />
                      <Text
                        style={[
                          TYPOGRAPHY.metadata,
                          TABULAR_NUMS,
                          {
                            color: summary.isStale ? colors.riskModText : colors.textMuted,
                            marginLeft: 5,
                          },
                        ]}
                      >
                        Ref close {formatCurrency(summary.last_completed_close, summary.currency)} · {summary.as_of_session}
                      </Text>
                    </View>

                    {summary.isStale ? (
                      <Badge variant="moderate" icon="clock" label="Stale" />
                    ) : (
                      <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                        {profileEval.status === 'low' ? 'Fits profile' : 'Above band'}
                      </Text>
                    )}
                  </View>
                </Card>
              );
            })}

            {cleanedValidTicker &&
            !enrichedList.some((s) => s.summary.ticker === cleanedValidTicker) ? (
              <Button
                label={`Analyze "${cleanedValidTicker}" Risk Dossier`}
                icon="arrow-right"
                variant="outline"
                onPress={handleOpenSearchedTicker}
                fullWidth
              />
            ) : null}
          </View>
        )}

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
  titleBlock: {
    marginBottom: 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.control,
    minHeight: 48,
    paddingLeft: 12,
    paddingRight: 4,
  },
  searchIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    paddingVertical: 10,
  },
  clearBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 2,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterText: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 13,
    fontWeight: '600',
  },
  listSection: {
    gap: SPACING.cardGap,
  },
  assetCard: {
    paddingBottom: 12,
  },
  assetTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  identityCol: {
    flex: 1,
  },
  tickerLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  riskStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.control,
    marginTop: 12,
    paddingVertical: 10,
  },
  riskCell: {
    flex: 1,
    paddingHorizontal: 10,
  },
  riskMetricVal: {
    fontFamily: FONT_FAMILIES.bold,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    marginTop: 3,
  },
  vDivider: {
    width: 1,
    height: 28,
  },
  metaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  timestampRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
});
