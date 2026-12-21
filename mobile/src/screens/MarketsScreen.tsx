import {AtlasHeader, AtlasRow} from '../components/Atlas';
import {SegmentedControl,TextField} from '../components/ui';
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

  return <SafeAreaView edges={['top']} style={{flex:1,backgroundColor:colors.background}}>
    <ScrollView contentContainerStyle={{padding:24,gap:18,width:'100%',maxWidth:760,alignSelf:'center'}} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={()=>loadLiveQuotes(true)} tintColor={colors.accent}/>}>
      <AtlasHeader title="Markets" subtitle="Find your next investment to explore."/>
      <OfflineBanner visible={backendStatus==='offline'} onRetry={()=>{testBackendConnection();}}/>
      <TextField label="Search markets" placeholder="Search ticker or company" value={query} onChangeText={handleQueryChange} autoCapitalize="characters" onSubmitEditing={handleOpenSearchedTicker} error={validationError??undefined}/>
      {query.length>0&&<View style={{flexDirection:'row',gap:12}}><Button label="Clear" variant="secondary" onPress={()=>handleQueryChange('')} style={{flex:1}}/><Button label="Open ticker" onPress={handleOpenSearchedTicker} loading={loading} disabled={!cleanedValidTicker} style={{flex:1}}/></View>}
      <SegmentedControl<RiskTierFilter> value={riskFilter} onChange={setRiskFilter} options={[{value:'all',label:'All'},{value:'low',label:'Low'},{value:'moderate',label:'Moderate'},{value:'high',label:'High'}]}/>
      <Text style={[TYPOGRAPHY.metadata,{color:colors.textSecondary}]}>Historical volatility · Low &lt;18% · Moderate 18–28% · High &gt;28%</Text>
      {lookupError&&<StateView kind="error" message={lookupError} actionLabel="Try again" onAction={handleOpenSearchedTicker}/>}
      {loading&&!watchlist.length?<StateView kind="loading"/>:!filteredList.length?<StateView kind="empty" title="No matching investments" message="Try another ticker or clear the risk filter." actionLabel="Clear filters" onAction={()=>{handleQueryChange('');setRiskFilter('all');}}/>:<Card>{filteredList.map(({summary,risk})=><AtlasRow key={summary.ticker} title={summary.ticker} detail={summary.companyName+' · '+risk.riskTierLabel+' · '+(summary.data_status==='sample'?'Sample':summary.isStale?'Stale':summary.source)} value={formatCurrency(summary.last_completed_close,summary.currency)} onPress={()=>navigation.navigate('StockDetail',{ticker:summary.ticker})}/>)}</Card>}
      <Text style={[TYPOGRAPHY.metadata,{color:colors.textSecondary}]}>Prices reflect completed sessions, not live quotes. Tap an investment for price history, model signals and risk factors.</Text>
    </ScrollView>
  </SafeAreaView>;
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
