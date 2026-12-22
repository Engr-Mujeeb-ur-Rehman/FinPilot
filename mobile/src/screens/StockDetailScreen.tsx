import { newsTone } from '../utils/investmentRisk';
import {SegmentedControl} from '../components/ui';
import { Feather } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  Linking,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BarChart, LineChart } from 'react-native-gifted-charts';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Line, Rect } from 'react-native-svg';

import { RiskGauge } from '../components/risk';
import { InvestmentRisk } from '../components/InvestmentRisk';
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
import {
  SAMPLE_BARS_MAP,
  SAMPLE_RETRIEVED_AT,
  buildStockAnalysisFromBars,
  generateSampleBars,
} from '../data/sampleData';
import { MarketsStackParamList } from '../navigation/types';
import { standalone, fetchStockAnalysis, fetchStockHistory } from '../services/api';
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
  HistoryPeriod,
  IndicatorKey,
  SentimentUnavailableReason,
  StockAnalysis,
  StockBar,
} from '../types/finpilot';
import {
  computeAssetRiskStats,
  computeEMA,
  computeMACD,
  computeRSI,
  computeSMA,
  formatCurrency,
  formatPercent,
  formatSignedPctValue,
} from '../utils/finance';

type Props = NativeStackScreenProps<MarketsStackParamList, 'StockDetail'>;

const PERIODS: { value: HistoryPeriod; label: string; sliceCount: number }[] = [
  { value: '1mo', label: '1M', sliceCount: 22 },
  { value: '3mo', label: '3M', sliceCount: 45 },
  { value: '6mo', label: '6M', sliceCount: 68 },
  { value: '1y', label: '1Y', sliceCount: 90 },
];

const INDICATORS: { key: IndicatorKey; label: string }[] = [
  { key: 'SMA', label: 'SMA (20)' },
  { key: 'EMA', label: 'EMA (12)' },
  { key: 'RSI', label: 'RSI (14)' },
  { key: 'MACD', label: 'MACD' },
];

function getSentimentUnavailableMessage(reason: SentimentUnavailableReason | null): string {
  switch (reason) {
    case 'sample_data':
      return 'You’re seeing example prices. Check your connection to see real news.';
    case 'model_unavailable':
      return 'We couldn’t read the news right now. You can still check risk using past prices.';
    case 'no_valid_headlines':
      return 'No matching headlines were found in the last seven days.';
    case 'service_unavailable':
      return 'We couldn’t check the news in time. Pull down to try again.';
    case 'not_configured':
    case 'source_unavailable':
    default:
      return 'News is unavailable. Pull down to retry. Price-based risk is still available.';
  }
}

export function StockDetailScreen({ route }: Props) {
  const ticker = route.params.ticker.trim().toUpperCase();
  const [atlasTab,setAtlasTab]=useState<'price'|'signal'|'factors'|'risk'>('risk');
  useEffect(() => { setAtlasTab('risk'); }, [ticker, route.params.riskRequest]);
  const { colors } = useTheme();
  const {
    apiBaseUrl,
    holdings,
    backendStatus,
    riskTolerance,
    savePredictionSnapshot,
    cacheBars,
    testBackendConnection,
  } = useAppData();

  const [period, setPeriod] = useState<HistoryPeriod>('3mo');
  const [activeIndicators, setActiveIndicators] = useState<IndicatorKey[]>(['SMA']);
  const [bars, setBars] = useState<StockBar[]>([]);
  const [priceError, setPriceError] = useState('');
  const [analysis, setAnalysis] = useState<StockAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [shapExpanded, setShapExpanded] = useState(true);
  const [saveFeedback, setSaveFeedback] = useState<{
    tone: 'low' | 'neutral';
    message: string;
  } | null>(null);

  const canFetchPrices = standalone || backendStatus === 'connected';
  const loadStockData = useCallback(
    async (selectedPeriod: HistoryPeriod, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setSaveFeedback(null);

      try {
        if (canFetchPrices) {
          const [history, remoteAnalysis] = await Promise.all([
            fetchStockHistory(apiBaseUrl, ticker, selectedPeriod).catch(() => null),
            fetchStockAnalysis(apiBaseUrl, ticker).catch((error) => {
              if (!__DEV__) throw error;
              return null;
            }),
          ]);
          if (!__DEV__ && !remoteAnalysis) throw new Error('Analysis unavailable');
          // A slow chart must never replace verified risk scenarios with sample data.
          if (!history?.bars.length && remoteAnalysis) {
            setBars([]);
            setAnalysis(remoteAnalysis);
            return;
          }
          if (history?.bars.length) {
            setBars(history.bars);
            cacheBars(ticker, history.bars);
            setAnalysis(
              remoteAnalysis ??
                buildStockAnalysisFromBars(
                  ticker,
                  history.bars,
                  history.source,
                  history.data_status,
                  history.retrieved_at,
                ),
            );
            return;
          }
        }
        throw new Error('Use sample fallback');
      } catch (error) {
        if (!__DEV__) {
          const message = error instanceof Error ? error.message : '';
          setPriceError(message.startsWith('Choose a US') || message.startsWith('Prices are out') ||
            message.startsWith('Market data is') || message.startsWith('No completed trading')
            ? message : '');

          setBars([]);
          setAnalysis(null);
          return;
        }
        const fullSample = SAMPLE_BARS_MAP[ticker] ?? generateSampleBars(ticker, 90);
        const periodMeta = PERIODS.find((p) => p.value === selectedPeriod) ?? PERIODS[1];
        const sliced = fullSample.slice(Math.max(0, fullSample.length - periodMeta.sliceCount));
        setBars(sliced);
        cacheBars(ticker, fullSample);
        setAnalysis(
          buildStockAnalysisFromBars(
            ticker,
            sliced,
            'sample (yfinance schema)',
            'sample',
            SAMPLE_RETRIEVED_AT,
          ),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiBaseUrl, canFetchPrices, cacheBars, ticker],
  );

  useEffect(() => {
    loadStockData(period, false);
  }, [loadStockData, period]);

  const toggleIndicator = (key: IndicatorKey) => {
    setActiveIndicators((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleSavePrediction = async () => {
    if (!analysis) return;
    const result = await savePredictionSnapshot(analysis);
    if (result.created) {
      setSaveFeedback({
        tone: 'low',
        message: `Snapshot saved for ${analysis.ticker} (${analysis.as_of_session} → ${analysis.target_session}).`,
      });
    } else {
      setSaveFeedback({
        tone: 'neutral',
        message: `Snapshot already recorded for ${analysis.ticker} on ${analysis.as_of_session} (${analysis.prediction.model_version}).`,
      });
    }
  };

  const assetRisk = useMemo(() => computeAssetRiskStats(bars), [bars]);

  const chartWidth = Math.max(240, Dimensions.get('window').width - 96);

  const computedSeries = useMemo(() => {
    if (bars.length === 0) {
      return {
        priceData: [],
        overlayData: undefined,
        overlayLabel: '',
        minPrice: 0,
        maxPrice: 100,
        rsiData: [],
        macdData: [],
        latestBar: null as StockBar | null,
      };
    }

    const closes = bars.map((b) => b.close);
    const sma = computeSMA(closes, Math.min(20, Math.max(5, Math.floor(closes.length / 3))));
    const ema = computeEMA(closes, Math.min(12, Math.max(4, Math.floor(closes.length / 4))));
    const rsi = computeRSI(closes, 14);
    const macd = computeMACD(closes);

    const step = Math.max(1, Math.floor(bars.length / 4));
    const priceData = bars.map((b, i) => ({
      value: b.close,
      label: i % step === 0 || i === bars.length - 1 ? b.session.slice(5) : '',
      labelTextStyle: { color: colors.textMuted, fontSize: 10 },
    }));

    const showSma = activeIndicators.includes('SMA');
    const showEma = activeIndicators.includes('EMA');
    let overlayData: { value: number }[] | undefined;
    let overlayLabel = '';

    if (showSma) {
      overlayData = bars.map((b, i) => ({ value: sma[i] ?? b.close }));
      overlayLabel = 'SMA (20)';
    } else if (showEma) {
      overlayData = bars.map((b, i) => ({ value: ema[i] ?? b.close }));
      overlayLabel = 'EMA (12)';
    }

    const allPrices = closes.concat(overlayData ? overlayData.map((d) => d.value) : []);
    const minVal = Math.min(...allPrices);
    const maxVal = Math.max(...allPrices);
    const pad = Math.max(1, (maxVal - minVal) * 0.12);

    const rsiData = bars
      .map((b, i) => ({
        value: rsi[i],
        label: i % step === 0 || i === bars.length - 1 ? b.session.slice(5) : '',
      }))
      .filter((item): item is { value: number; label: string } => item.value !== null)
      .map((item) => ({
        ...item,
        labelTextStyle: { color: colors.textMuted, fontSize: 10 },
      }));

    const macdData = bars
      .map((b, i) => ({
        value: macd.histogram[i],
        label: i % step === 0 ? b.session.slice(5) : '',
      }))
      .filter((item): item is { value: number; label: string } => item.value !== null)
      .slice(-20)
      .map((item) => ({
        value: item.value,
        label: item.label,
        frontColor: item.value >= 0 ? colors.riskLowText : colors.riskHighText,
        labelTextStyle: { color: colors.textMuted, fontSize: 9 },
      }));

    return {
      priceData,
      overlayData,
      overlayLabel,
      minPrice: Math.floor(minVal - pad),
      maxPrice: Math.ceil(maxVal + pad),
      rsiData,
      macdData,
      latestBar: bars[bars.length - 1],
    };
  }, [activeIndicators, bars, colors]);

  const upPct = analysis ? Math.round(analysis.prediction.probability_up * 100) : 50;
  const downPct = 100 - upPct;

  const maxShapAbs = useMemo(() => {
    if (!analysis || analysis.shap.drivers.length === 0) return 0.1;
    return Math.max(0.02, ...analysis.shap.drivers.map((d) => Math.abs(d.contribution)));
  }, [analysis]);

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadStockData(period, true)}
            tintColor={colors.accent}
          />
        }
      >
        <OfflineBanner
          visible={backendStatus === 'offline'}
          onRetry={() => {
            testBackendConnection();
            loadStockData(period, true);
          }}
        />

        {!loading && !analysis ? (
          <View style={{gap:16}}>
            <Text style={[TYPOGRAPHY.body,{color:colors.textPrimary}]}>We couldn’t check {ticker} right now</Text>
            <Text style={[TYPOGRAPHY.body,{color:colors.textSecondary}]}>{priceError || 'Check your connection and choose a US stock with at least 50 completed trading days. We need recent prices to calculate your risk.'}</Text>
            <Pressable accessibilityRole="button" onPress={()=>loadStockData(period)} style={{padding:16,backgroundColor:colors.accentSoft,borderRadius:16}}>
              <Text style={[TYPOGRAPHY.body,{color:colors.textPrimary}]}>Try again</Text>
            </Pressable>
          </View>
        ) : loading || !analysis ? (
          <StateView kind="loading" skeletonCount={4} />
        ) : (
          <>
<View style={{gap:6}}><Text style={[TYPOGRAPHY.screenTitle,{color:colors.textPrimary}]}>{analysis.companyName}</Text><Text style={[TYPOGRAPHY.heroMetric,{color:colors.textPrimary}]}>{formatCurrency(analysis.last_completed_close,analysis.currency)}</Text><Text style={[TYPOGRAPHY.metadata,{color:colors.textSecondary}]}>{analysis.ticker} · {analysis.data_status==='sample'?'Sample':analysis.source} · {analysis.as_of_session}{analysis.isStale?' · Stale':''}</Text></View>
 <SegmentedControl value={atlasTab} onChange={setAtlasTab} options={[{value:'risk',label:'Your Risk'},{value:'price',label:'Price'},{value:'signal',label:'Signal'},{value:'factors',label:'Factors'}]}/>
 <View style={atlasTab !== 'risk' ? {display:'none'} : undefined}>
   <InvestmentRisk key={analysis.ticker} analysis={analysis} existingValue={analysis.data_status === 'sample' ? 0 : holdings.reduce((total, item) => item.ticker === analysis.ticker ? total + item.quantity * analysis.last_completed_close : total, 0)} />
 </View>
 {atlasTab === 'price' && !bars.length && (
   <Card><Text style={{color: colors.textPrimary}}>Price chart unavailable. Pull down to retry.</Text></Card>
 )}
 {atlasTab==='price' && bars.length > 0 && <>{/* 4. Historical OHLCV & Technical Indicators Card */}
            <Card>
              <SectionHeader
                title="Historical OHLCV & Indicators"
                subtitle="Completed daily bars used for feature & volatility calculations"
                metadata={analysis.currency}
              />

              {/* Period pills */}
              <View style={styles.periodRow}>
                {PERIODS.map((p) => {
                  const active = p.value === period;
                  return (
                    <Pressable
                      key={p.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setPeriod(p.value)}
                      style={({ pressed }) => [
                        styles.periodPill,
                        {
                          backgroundColor: active ? colors.accentSoft : colors.surfaceSubtle,
                          borderColor: active ? colors.accent : colors.border,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          TABULAR_NUMS,
                          { color: active ? colors.accent : colors.textSecondary },
                        ]}
                      >
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Main Price LineChart (react-native-gifted-charts + react-native-svg) */}
              <View style={styles.chartBox}>
                <LineChart
                  data={computedSeries.priceData}
                  data2={computedSeries.overlayData}
                  width={chartWidth}
                  height={176}
                  initialSpacing={8}
                  endSpacing={10}
                  spacing={Math.max(
                    6,
                    Math.floor(chartWidth / Math.max(computedSeries.priceData.length, 2)),
                  )}
                  color1={colors.accent}
                  color2={colors.chartTertiaryLine}
                  thickness1={2.2}
                  thickness2={1.6}
                  hideDataPoints
                  yAxisOffset={computedSeries.minPrice}
                  maxValue={Math.max(5, computedSeries.maxPrice - computedSeries.minPrice)}
                  noOfSections={4}
                  rulesColor={colors.chartGrid}
                  rulesType="solid"
                  yAxisColor={colors.border}
                  xAxisColor={colors.border}
                  yAxisTextStyle={{
                    color: colors.textMuted,
                    fontSize: 10,
                    fontVariant: ['tabular-nums'],
                  }}
                  xAxisLabelTextStyle={{
                    color: colors.textMuted,
                    fontSize: 10,
                  }}
                  yAxisLabelPrefix="$"
                  disableScroll
                />
              </View>

              {/* Chart legend */}
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendSwatch, { backgroundColor: colors.accent }]} />
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>
                    Completed Close
                  </Text>
                </View>
                {computedSeries.overlayLabel ? (
                  <View style={styles.legendItem}>
                    <View
                      style={[styles.legendSwatch, { backgroundColor: colors.chartTertiaryLine }]}
                    />
                    <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>
                      {computedSeries.overlayLabel}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Horizontally Scrollable Indicator Pills (>=44px height) */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.indicatorRow}
              >
                {INDICATORS.map((ind) => {
                  const active = activeIndicators.includes(ind.key);
                  return (
                    <Pressable
                      key={ind.key}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: active }}
                      onPress={() => toggleIndicator(ind.key)}
                      style={({ pressed }) => [
                        styles.indicatorPill,
                        {
                          backgroundColor: active ? colors.accentSoft : colors.surfaceSubtle,
                          borderColor: active ? colors.accent : colors.border,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Feather
                        name={active ? 'check-circle' : 'circle'}
                        size={14}
                        color={active ? colors.accent : colors.textMuted}
                        style={{ marginRight: 6 }}
                      />
                      <Text
                        style={[
                          styles.pillText,
                          { color: active ? colors.accent : colors.textSecondary },
                        ]}
                      >
                        {ind.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Active Technical Indicator Readings */}
              <View style={[styles.ohlcvGrid, { borderTopColor: colors.border }]}>
                {computedSeries.latestBar ? (
                  <>
                    <MetricRow
                      label="Last Session OHLC"
                      value={`O ${formatCurrency(computedSeries.latestBar.open)} · H ${formatCurrency(computedSeries.latestBar.high)}`}
                      secondaryValue={`L ${formatCurrency(computedSeries.latestBar.low)} · C ${formatCurrency(computedSeries.latestBar.close)}`}
                      divider
                    />
                    <MetricRow
                      label="SMA (20) / EMA (12)"
                      value={`${analysis.technical.sma_20 !== null ? formatCurrency(analysis.technical.sma_20) : '—'} / ${analysis.technical.ema_12 !== null ? formatCurrency(analysis.technical.ema_12) : '—'}`}
                      divider
                    />
                    <MetricRow
                      label="RSI (14) / MACD"
                      value={`${analysis.technical.rsi_14 !== null ? analysis.technical.rsi_14.toFixed(1) : '—'} / ${analysis.technical.macd !== null ? analysis.technical.macd.toFixed(2) : '—'}`}
                    />
                  </>
                ) : null}
              </View>

              {activeIndicators.includes('RSI') && computedSeries.rsiData.length > 2 ? (
                <View style={[styles.subChartBlock, { borderTopColor: colors.border }]}>
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary, marginBottom: 8 }]}>
                    RSI (14) Oscillator · Reference bounds 30 / 70
                  </Text>
                  <LineChart
                    data={computedSeries.rsiData}
                    width={chartWidth}
                    height={100}
                    maxValue={100}
                    noOfSections={2}
                    initialSpacing={6}
                    spacing={Math.max(
                      6,
                      Math.floor(chartWidth / Math.max(computedSeries.rsiData.length, 2)),
                    )}
                    color={colors.chartSecondaryLine}
                    thickness={1.8}
                    hideDataPoints
                    rulesColor={colors.chartGrid}
                    yAxisColor={colors.border}
                    xAxisColor={colors.border}
                    yAxisTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                    disableScroll
                  />
                </View>
              ) : null}

              {activeIndicators.includes('MACD') && computedSeries.macdData.length > 2 ? (
                <View style={[styles.subChartBlock, { borderTopColor: colors.border }]}>
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary, marginBottom: 8 }]}>
                    MACD Histogram (12, 26, 9)
                  </Text>
                  <BarChart
                    data={computedSeries.macdData}
                    width={chartWidth}
                    height={90}
                    barWidth={8}
                    spacing={6}
                    noOfSections={2}
                    rulesColor={colors.chartGrid}
                    yAxisColor={colors.border}
                    xAxisColor={colors.border}
                    yAxisTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                    disableScroll
                  />
                </View>
              ) : null}
            </Card>

            {/* 1. Asset Risk Profile & Reference Header Card (Risk-First) */}
            <Card>
              <View style={styles.headerTop}>
                <View style={styles.identityCol}>
                  <View style={styles.tickerBadgeRow}>
                    <Text style={[TYPOGRAPHY.screenTitle, { color: colors.textPrimary }]}>
                      {analysis.ticker}
                    </Text>
                    <Badge
                      variant={assetRisk.riskTier}
                      icon={
                        assetRisk.riskTier === 'low'
                          ? 'shield'
                          : assetRisk.riskTier === 'moderate'
                            ? 'alert-circle'
                            : 'alert-triangle'
                      }
                      label={assetRisk.riskTierLabel}
                    />
                  </View>
                  <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: 2 }]}>
                    {analysis.companyName}
                  </Text>
                </View>

                <Badge
                  variant="neutral"
                  icon="database"
                  label={analysis.data_status === 'sample' ? 'Sample' : analysis.source}
                />
              </View>

              {/* Hero Risk Gauge comparing asset volatility to user's tolerance */}
              <View style={[styles.gaugeBlock, { borderTopColor: colors.border }]}>
                <RiskGauge
                  annualizedVolatility={assetRisk.annualizedVolatility}
                  riskTolerance={riskTolerance}
                  title={`Historical volatility (${bars.length} sessions)`}
                />
              </View>

              {/* Secondary Reference Strip: Drawdown + Delayed Close + Session Change */}
              <View
                style={[
                  styles.refStrip,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                ]}
              >
                <View style={styles.refCell}>
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                    Max Drawdown
                  </Text>
                  <Text
                    style={[
                      styles.refValue,
                      TABULAR_NUMS,
                      { color: colors.textPrimary },
                    ]}
                  >
                    −{formatPercent(assetRisk.maxDrawdown, 1)}
                  </Text>
                </View>

                <View style={[styles.vDivider, { backgroundColor: colors.border }]} />

                <View style={styles.refCell}>
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                    Last Close
                  </Text>
                  <Text
                    style={[
                      styles.refValue,
                      TABULAR_NUMS,
                      { color: colors.textPrimary },
                    ]}
                  >
                    {formatCurrency(analysis.last_completed_close, analysis.currency)}
                  </Text>
                </View>

                <View style={[styles.vDivider, { backgroundColor: colors.border }]} />

                <View style={styles.refCell}>
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                    Session Move
                  </Text>
                  <Text
                    style={[
                      styles.refValue,
                      TABULAR_NUMS,
                      {
                        color:
                          analysis.change_pct >= 0 ? colors.riskLowText : colors.riskHighText,
                      },
                    ]}
                  >
                    {analysis.change_pct >= 0 ? '▲ ' : '▼ '}
                    {formatSignedPctValue(analysis.change_pct, 2)}
                  </Text>
                </View>
              </View>

              <View style={styles.timestampRow}>
                <Feather
                  name="clock"
                  size={13}
                  color={analysis.isStale ? colors.riskModText : colors.textMuted}
                />
                <Text
                  style={[
                    TYPOGRAPHY.metadata,
                    TABULAR_NUMS,
                    {
                      color: analysis.isStale ? colors.riskModText : colors.textMuted,
                      marginLeft: 6,
                    },
                  ]}
                >
                  Data as of: {analysis.as_of_session} (Delayed)
                </Text>
                {analysis.isStale ? (
                  <Badge variant="moderate" icon="clock" label="Stale" style={{ marginLeft: 8 }} />
                ) : null}
              </View>
            </Card>

</>}{atlasTab==='signal'&&<>{/* 2. Model Signal Card (Promoted above chart for decision-support clarity) */}
            <Card style={{backgroundColor:colors.accentSoft}}>
              <View style={styles.signalHeader}>
                <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary, flex: 1 }]}>
                  Next-Session Direction Estimate
                </Text>
                <Badge variant="neutral" icon="cpu" label={analysis.prediction.model_version} />
              </View>

              <View style={styles.scoreSummaryRow}>
                <Text
                  style={[
                    TYPOGRAPHY.bodyStrong,
                    TABULAR_NUMS,
                    { color: colors.textPrimary },
                  ]}
                >
                  Uncalibrated UP Score: {upPct}%
                </Text>
                <Badge
                  variant={analysis.prediction.direction === 'UP' ? 'low' : 'high'}
                  icon={analysis.prediction.direction === 'UP' ? 'arrow-up-right' : 'arrow-down-right'}
                  label={
                    analysis.prediction.direction === 'UP'
                      ? '▲ Upward Estimate'
                      : '▼ Downward Estimate'
                  }
                />
              </View>

              {/* Horizontal Probability Split Bar */}
              <View
                style={[styles.splitBarTrack, { backgroundColor: colors.surfaceSubtle }]}
                accessibilityLabel={`Uncalibrated UP score ${upPct} percent, DOWN score ${downPct} percent`}
              >
                <View
                  style={[
                    styles.splitSegment,
                    {
                      flex: upPct,
                      backgroundColor: colors.riskLowText,
                      borderTopLeftRadius: RADII.pill,
                      borderBottomLeftRadius: RADII.pill,
                    },
                  ]}
                />
                <View style={{ width: 2, backgroundColor: colors.surface }} />
                <View
                  style={[
                    styles.splitSegment,
                    {
                      flex: downPct,
                      backgroundColor: colors.riskHighText,
                      borderTopRightRadius: RADII.pill,
                      borderBottomRightRadius: RADII.pill,
                    },
                  ]}
                />
              </View>

              <View style={styles.splitLabelsRow}>
                <Text style={[TYPOGRAPHY.metadata, TABULAR_NUMS, { color: colors.riskLowText }]}>
                  ▲ UP {upPct}%
                </Text>
                <Text style={[TYPOGRAPHY.metadata, TABULAR_NUMS, { color: colors.riskHighText }]}>
                  ▼ DOWN {downPct}%
                </Text>
              </View>

              <View style={[styles.signalMetaBox, { borderTopColor: colors.border }]}>
                <MetricRow
                  label="As-of Session"
                  value={analysis.as_of_session}
                  divider
                />
                <MetricRow
                  label="Target Session"
                  value={analysis.target_session}
                  divider
                />
                <MetricRow
                  label="Calibration Status"
                  value="Uncalibrated Model Score"
                />
              </View>

              <Button
                label="Save Prediction Snapshot"
                icon="bookmark"
                onPress={handleSavePrediction}
                fullWidth
                style={{ marginTop: 12 }}
              />

              {saveFeedback ? (
                <View style={styles.feedbackRow}>
                  <Badge
                    variant={saveFeedback.tone}
                    icon={saveFeedback.tone === 'low' ? 'check-circle' : 'info'}
                    label={saveFeedback.tone === 'low' ? 'Saved' : 'Recorded'}
                  />
                  <Text
                    style={[
                      TYPOGRAPHY.metadata,
                      { color: colors.textSecondary, flex: 1, marginLeft: 8 },
                    ]}
                  >
                    {saveFeedback.message}
                  </Text>
                </View>
              ) : null}
            </Card>

</>}{atlasTab==='factors'&&<>{/* 3. SHAP Top Drivers Card (Directly paired with Model Signal) */}
            <Card>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: shapExpanded }}
                onPress={() => setShapExpanded((prev) => !prev)}
                style={styles.collapsibleHeader}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
                    SHAP Top Drivers
                  </Text>
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 2 }]}>
                    Why the model produced this score · Model {analysis.shap.model_version}
                  </Text>
                </View>
                <Feather
                  name={shapExpanded ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color={colors.textSecondary}
                />
              </Pressable>

              {shapExpanded ? (
                !analysis.shap.available || analysis.shap.drivers.length === 0 ? (
                  <View
                    style={[
                      styles.noNewsBox,
                      {
                        marginTop: 12,
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Feather name="cpu" size={16} color={colors.textMuted} />
                    <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, flex: 1 }]}>
                      Per-prediction SHAP feature attributions are scheduled for Phase P2. Model{' '}
                      {analysis.prediction.model_version} currently serves technical baseline inference.
                    </Text>
                  </View>
                ) : (
                <View style={styles.shapList}>
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginBottom: 8 }]}>Contributions are in model log-odds, not probability points. They describe this score, not what caused the market to move.</Text>
                  {analysis.shap.drivers.map((driver) => {
                    const isPositive = driver.contribution >= 0;
                    const ratio = Math.min(1, Math.abs(driver.contribution) / maxShapAbs);
                    const barHalfWidth = 90;
                    const fillWidth = Math.max(4, ratio * barHalfWidth);
                    const rectX = isPositive ? barHalfWidth : barHalfWidth - fillWidth;

                    return (
                      <View
                        key={driver.feature}
                        style={[styles.shapRow, { borderTopColor: colors.border }]}
                      >
                        <View style={styles.shapLabelRow}>
                          <Text
                            style={[TYPOGRAPHY.body, { color: colors.textPrimary, flex: 1 }]}
                            numberOfLines={1}
                          >
                            {driver.label}
                          </Text>
                          <Text
                            style={[
                              TYPOGRAPHY.metadata,
                              TABULAR_NUMS,
                              {
                                color: isPositive ? colors.riskLowText : colors.riskHighText,
                                fontFamily: FONT_FAMILIES.semiBold,
                                fontWeight: '600',
                              },
                            ]}
                          >
                            {isPositive ? '+' : ''}
                            {driver.contribution.toFixed(3)}
                          </Text>
                        </View>

                        <View style={styles.shapBarWrap}>
                          <Svg width={barHalfWidth * 2} height={14}>
                            <Rect
                              x={0}
                              y={3}
                              width={barHalfWidth * 2}
                              height={8}
                              rx={4}
                              fill={colors.surfaceSubtle}
                            />
                            <Rect
                              x={rectX}
                              y={3}
                              width={fillWidth}
                              height={8}
                              rx={4}
                              fill={isPositive ? colors.riskLowText : colors.riskHighText}
                            />
                            <Line
                              x1={barHalfWidth}
                              y1={0}
                              x2={barHalfWidth}
                              y2={14}
                              stroke={colors.textMuted}
                              strokeWidth={1}
                            />
                          </Svg>
                          <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                            {isPositive ? '+ UP' : '− DOWN'}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
                )
              ) : null}
            </Card>

            {/* 5. News headlines */}
            <Card>
              <View style={styles.signalHeader}>
                <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary, flex: 1 }]}>
                  What the news says
                </Text>
                {analysis.sentiment.available && analysis.sentiment.label ? (
                  <Badge
                    variant={
                      analysis.sentiment.label === 'Bullish'
                        ? 'low'
                        : analysis.sentiment.label === 'Bearish'
                          ? 'high'
                          : 'neutral'
                    }
                    icon={
                      analysis.sentiment.label === 'Bullish'
                        ? 'trending-up'
                        : analysis.sentiment.label === 'Bearish'
                          ? 'trending-down'
                          : 'minus'
                    }
                    label={newsTone(analysis.sentiment.label)}
                    tabular
                  />
                ) : (
                  <Badge variant="neutral" icon="file-text" label="News unavailable" />
                )}
              </View>

              {!analysis.sentiment.available ? (
                <View
                  style={[
                    styles.noNewsBox,
                    { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  ]}
                >
                  <Feather name="file-text" size={16} color={colors.textMuted} />
                  <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, flex: 1 }]}>
                    {getSentimentUnavailableMessage(analysis.sentiment.reason)}
                  </Text>
                </View>
              ) : (
                <View style={styles.headlinesList}>
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                    {analysis.sentiment.headline_count} {analysis.sentiment.headline_count === 1 ? 'headline' : 'headlines'}{'\n'}
                    {analysis.sentiment.headlines[0]?.provider_id?.startsWith('yahoo:')
                      ? `Yahoo Finance · Updated ${new Date(analysis.sentiment.retrieved_at!).toLocaleString()}`
                      : `Local import · Through ${analysis.sentiment.as_of_session}`}
                  </Text>
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                    These labels describe how the news sounds. They can’t tell you whether the stock price will rise or fall.
                  </Text>
                  {analysis.sentiment.headlines.map((headline, idx) => (
                    <View
                      key={headline.provider_id ?? `${headline.ticker}-${headline.published_at}-${idx}`}
                      style={[
                        styles.headlineRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                      ]}
                    >
                      <Text
                        style={[TYPOGRAPHY.body, { color: colors.textPrimary }]}
                        accessibilityRole={headline.url?.startsWith('https://') ? 'link' : undefined}
                        onPress={headline.url?.startsWith('https://') ? () => {
                          Linking.openURL(headline.url!).catch(() => Alert.alert('Unable to open this article'));
                        } : undefined}
                      >
                        {headline.title}{headline.url?.startsWith('https://') ? ' ↗' : ''}
                      </Text>
                      <View style={styles.headlineMeta}>
                        <Text
                          style={[
                            TYPOGRAPHY.metadata,
                            TABULAR_NUMS,
                            { color: colors.textMuted, flex: 1 },
                          ]}
                        >
                          {headline.source} · {new Date(headline.published_at).toLocaleString()}
                        </Text>
                        <Badge
                          variant={
                            headline.label === 'Bullish'
                              ? 'low'
                              : headline.label === 'Bearish'
                                ? 'high'
                                : 'neutral'
                          }
                          icon={
                            headline.label === 'Bullish'
                              ? 'arrow-up'
                              : headline.label === 'Bearish'
                                ? 'arrow-down'
                                : 'minus'
                          }
                          label={newsTone(headline.label)}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </Card>
            </>}
          </>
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
  headerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  identityCol: {
    flex: 1,
  },
  tickerBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gaugeBlock: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  refStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.control,
    marginTop: 14,
    paddingVertical: 10,
  },
  refCell: {
    flex: 1,
    paddingHorizontal: 10,
  },
  refValue: {
    fontFamily: FONT_FAMILIES.bold,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    marginTop: 2,
  },
  vDivider: {
    width: 1,
    height: 28,
  },
  timestampRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  periodRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  periodPill: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 13,
    fontWeight: '600',
  },
  chartBox: {
    marginVertical: 4,
    overflow: 'hidden',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 8,
    marginBottom: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendSwatch: {
    width: 10,
    height: 3,
    borderRadius: 2,
  },
  indicatorRow: {
    gap: 8,
    paddingBottom: 4,
  },
  indicatorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  ohlcvGrid: {
    marginTop: 12,
    paddingTop: 4,
    borderTopWidth: 1,
  },
  subChartBlock: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    overflow: 'hidden',
  },
  signalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  scoreSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  splitBarTrack: {
    flexDirection: 'row',
    height: 12,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  splitSegment: {
    height: '100%',
  },
  splitLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  signalMetaBox: {
    marginTop: 12,
    paddingTop: 4,
    borderTopWidth: 1,
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH_TARGET,
    gap: 8,
  },
  shapList: {
    marginTop: 8,
  },
  shapRow: {
    borderTopWidth: 1,
    paddingTop: 10,
    paddingBottom: 6,
  },
  shapLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  shapBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  noNewsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: RADII.control,
    borderWidth: 1,
  },
  headlinesList: {
    gap: 2,
  },
  headlineRow: {
    paddingVertical: 10,
  },
  headlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 8,
  },
});
