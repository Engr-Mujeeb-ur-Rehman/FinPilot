import { DirectionStudyCard } from '../components/DirectionStudyCard';
import {AtlasHeader,AtlasRow} from '../components/Atlas';
import {Button} from '../components/ui';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Badge,
  Card,
  DisclaimerBanner,
  MetricRow,
  OfflineBanner,
  SectionHeader,
  SegmentedControl,
  StateView,
} from '../components/ui';
import { useAppData } from '../context/AppDataContext';
import { MODEL_VERSION_HISTORY } from '../data/sampleData';
import { fetchSimilarExperiences } from '../services/api';
import { SimilarHistoricalCase } from '../types/finpilot';
import { useTheme } from '../theme/ThemeContext';
import {
  FONT_FAMILIES,
  RADII,
  SPACING,
  TABULAR_NUMS,
  TYPOGRAPHY,
} from '../theme/tokens';
import {
  computeResolvedMetrics,
  formatCurrency,
  formatPercent,
  formatSignedPctValue,
} from '../utils/finance';

type OutcomeFilter = 'all' | 'resolved' | 'pending';

export function InsightsScreen() {
  const [atlasView,setAtlasView]=useState<'overview'|'evaluation'|'history'|'models'|'historical'>('overview');
  const { colors } = useTheme();
  const { hydrated, apiBaseUrl, backendStatus, predictions, modelsStatus, testBackendConnection } =
    useAppData();
  const [filter, setFilter] = useState<OutcomeFilter>('all');
  const [similarCases, setSimilarCases] = useState<SimilarHistoricalCase[]>([]);
  const [similarLoading, setSimilarLoading] = useState(false);
  const latestPredictionId = useMemo(() => {
    const latest = predictions.find((item) => Number.isInteger(Number(item.id)) && Number(item.id) > 0);
    return latest ? Number(latest.id) : null;
  }, [predictions]);

  useEffect(() => {
    if (atlasView !== 'historical' || backendStatus !== 'connected' || latestPredictionId === null) {
      setSimilarCases([]);
      return;
    }
    let active = true;
    setSimilarLoading(true);
    fetchSimilarExperiences(apiBaseUrl, latestPredictionId)
      .then((rows) => { if (active) setSimilarCases(rows); })
      .catch(() => { if (active) setSimilarCases([]); })
      .finally(() => { if (active) setSimilarLoading(false); });
    return () => { active = false; };
  }, [atlasView, apiBaseUrl, backendStatus, latestPredictionId]);

  const activeVersionLabel = modelsStatus?.active_model_version ?? 'Unavailable';
  const monitoredPredictions = useMemo(
    () => predictions.filter((item) => /^\d+$/.test(item.id) && item.model_version === modelsStatus?.active_model_version),
    [predictions, modelsStatus?.active_model_version],
  );
  const metrics = useMemo(() => computeResolvedMetrics(monitoredPredictions), [monitoredPredictions]);
  const correctCount = monitoredPredictions.filter((item) => item.outcome_status === 'correct').length;
  const incorrectCount = metrics.resolvedCount - correctCount;
  const release = modelsStatus?.monitoring;
  const activeBackendModel = useMemo(
    () => modelsStatus?.models.find((m) => m.status === 'active') ?? null,
    [modelsStatus],
  );
  const holdoutTestMetrics = useMemo(
    () => activeBackendModel?.metrics.find((m) => m.split_name === 'test') ?? null,
    [activeBackendModel],
  );

  const filteredPredictions = useMemo(() => {
    if (filter === 'resolved') {
      return predictions.filter((p) => p.outcome_status !== 'pending');
    }
    if (filter === 'pending') {
      return predictions.filter((p) => p.outcome_status === 'pending');
    }
    return predictions;
  }, [filter, predictions]);

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
<AtlasHeader title={atlasView==='overview'?'Insights':atlasView==='history'?'Prediction history':atlasView==='evaluation'?'Model evaluation':atlasView==='models'?'Model versions':'Historical cases'}/>
 {atlasView!=='overview'&&<Button label="Back to insights" variant="secondary" onPress={()=>setAtlasView('overview')}/>}
 {atlasView==='overview'&&<><Card style={{backgroundColor:colors.accentSoft,gap:8}}><Text style={[TYPOGRAPHY.body,{color:colors.textPrimary}]}>Learning from outcomes</Text><Text style={[TYPOGRAPHY.heroMetric,{color:colors.textPrimary}]}>{metrics.accuracy!==null?formatPercent(metrics.accuracy,1):'Awaiting results'}</Text><Text style={[TYPOGRAPHY.body,{color:colors.textSecondary}]}>{metrics.resolvedCount} resolved live predictions · {metrics.pendingCount} pending</Text></Card><Card><AtlasRow title="Prediction history" detail={predictions.length+' saved snapshots'} onPress={()=>setAtlasView('history')}/><AtlasRow title="Model evaluation" detail="Accuracy, F1 and holdout results" onPress={()=>setAtlasView('evaluation')}/><AtlasRow title="Model versions" detail="Promotion and calibration history" onPress={()=>setAtlasView('models')}/><AtlasRow title="Historical cases" detail="Similar resolved predictions" onPress={()=>setAtlasView('historical')}/></Card></>}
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
{atlasView==='evaluation'&&<>
            <DirectionStudyCard />
            {/* 1. Evaluation Metrics Card */}
            <Card>
              <SectionHeader
                title="Evaluation Metrics"
                subtitle="Active model outcomes from your saved server predictions"
                metadata={`Active: ${activeVersionLabel}`}
              />

              <View style={styles.metricsGrid}>
                <View
                  style={[
                    styles.metricTile,
                    { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                    Accuracy
                  </Text>
                  <Text
                    style={[
                      styles.tileValue,
                      TABULAR_NUMS,
                      { color: colors.textPrimary },
                    ]}
                  >
                    {metrics.accuracy !== null ? formatPercent(metrics.accuracy, 1) : '—'}
                  </Text>
                </View>

                <View
                  style={[
                    styles.metricTile,
                    { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                    F1 Score
                  </Text>
                  <Text
                    style={[
                      styles.tileValue,
                      TABULAR_NUMS,
                      { color: colors.textPrimary },
                    ]}
                  >
                    {metrics.f1Score !== null ? metrics.f1Score.toFixed(2) : '—'}
                  </Text>
                </View>

                <View
                  style={[
                    styles.metricTile,
                    { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>
                    Resolved
                  </Text>
                  <Text
                    style={[
                      styles.tileValue,
                      TABULAR_NUMS,
                      { color: colors.textPrimary },
                    ]}
                  >
                    {metrics.resolvedCount}
                  </Text>
                </View>
              </View>

              {metrics.resolvedCount > 0 && (
                <View style={{ gap: 6, marginTop: 12 }}>
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>
                    {correctCount} correct · {incorrectCount} incorrect
                  </Text>
                  <View accessibilityRole="image" accessibilityLabel={`${correctCount} correct and ${incorrectCount} incorrect`} style={{ height: 9, flexDirection: 'row', overflow: 'hidden', borderRadius: 5 }}>
                    {correctCount > 0 && <View style={{ flex: correctCount, backgroundColor: colors.riskLowText }} />}
                    {incorrectCount > 0 && <View style={{ flex: incorrectCount, backgroundColor: colors.riskHighText }} />}
                  </View>
                </View>
              )}

              <Text style={[TYPOGRAPHY.metadata, TABULAR_NUMS, { color: colors.textMuted, marginTop: 10 }]}>
                {metrics.resolvedCount === 0
                  ? `Insufficient resolved live outcomes yet (${metrics.pendingCount} pending next-session close).`
                  : `Pending snapshots excluded from score calculation: ${metrics.pendingCount}`}
              </Text>

              {holdoutTestMetrics ? (
                <View style={{ marginTop: 10 }}>
                  <MetricRow
                    label="Offline Holdout Test Accuracy"
                    value={
                      holdoutTestMetrics.accuracy !== null
                        ? `${formatPercent(holdoutTestMetrics.accuracy, 1)} (n=${holdoutTestMetrics.n_observations})`
                        : '—'
                    }
                    divider
                  />
                  <MetricRow
                    label="Offline Holdout Test F1"
                    value={
                      holdoutTestMetrics.f1 !== null ? holdoutTestMetrics.f1.toFixed(3) : '—'
                    }
                  />
                </View>
              ) : null}
            </Card>

</>}
{atlasView==='history'&&<>{/* 2. Prediction Outcome History */}
            <View style={styles.sectionBlock}>
              <SectionHeader
                title="Prediction Outcome History"
                metadata={`${filteredPredictions.length} records`}
              />

              <SegmentedControl<OutcomeFilter>
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'resolved', label: 'Resolved' },
                  { value: 'pending', label: 'Pending' },
                ]}
                style={{ marginBottom: 10 }}
              />

              {filteredPredictions.length === 0 ? (
                <StateView
                  kind="empty"
                  title="No predictions in this view"
                  message="Save a prediction snapshot from any stock detail page to track realized next-session outcomes."
                />
              ) : (
                <View style={styles.listGap}>
                  {filteredPredictions.map((pred) => {
                    const upPct = Math.round(pred.probability_up * 100);
                    const outcomeBadge =
                      pred.outcome_status === 'correct'
                        ? { variant: 'low' as const, icon: 'check' as const, label: 'Correct ✓' }
                        : pred.outcome_status === 'incorrect'
                          ? { variant: 'high' as const, icon: 'x' as const, label: 'Incorrect ✕' }
                          : { variant: 'neutral' as const, icon: 'clock' as const, label: 'Pending ◷' };

                    return (
                      <Card key={pred.id}>
                        <View style={styles.outcomeHeader}>
                          <View style={styles.tickerGroup}>
                            <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
                              {pred.ticker}
                            </Text>
                            <Badge
                              variant="neutral"
                              icon="cpu"
                              label={pred.model_version}
                            />
                          </View>
                          <Badge
                            variant={outcomeBadge.variant}
                            icon={outcomeBadge.icon}
                            label={outcomeBadge.label}
                          />
                        </View>

                        <View style={[styles.divider, { backgroundColor: colors.border }]} />

                        <MetricRow
                          label="Predicted Direction & Score"
                          value={`${pred.direction} (${upPct}% uncalibrated UP)`}
                          valueTone={pred.direction === 'UP' ? 'low' : 'high'}
                          divider
                        />
                        <MetricRow
                          label="As-of Close → Realized Close"
                          value={
                            pred.realized_close !== null
                              ? `${formatCurrency(pred.as_of_close)} → ${formatCurrency(pred.realized_close)}`
                              : `${formatCurrency(pred.as_of_close)} → Pending`
                          }
                          divider
                        />
                        <MetricRow
                          label="As-of / Target Session"
                          value={`${pred.as_of_session} → ${pred.target_session}`}
                        />
                      </Card>
                    );
                  })}
                </View>
              )}
            </View>

</>}
{atlasView==='models'&&<>{/* 3. Model Version & Promotion Log */}
            <View style={styles.sectionBlock}>
              <SectionHeader
                title="Model Version & Promotion Log"
                subtitle="Chronological artifact registry and calibration status"
              />

              <Card>
                <MetricRow label="Active model" value={activeVersionLabel} divider />
                <MetricRow label="Previous model" value={release?.previous_version ?? 'None recorded'} divider />
                <MetricRow label="Latest candidate" value={release?.candidate_version ?? 'None evaluated'} divider />
                <MetricRow label="Learning status" value={release?.candidate_status === 'candidate' ? 'Awaiting review' : (release?.candidate_status ?? 'Idle')} divider />
                <MetricRow label="Last evaluation" value={release?.last_evaluated_at?.slice(0, 10) ?? '—'} divider />
                <MetricRow label="Last release change" value={release?.last_release_at?.slice(0, 10) ?? '—'} />
                <Button label="Refresh model status" variant="secondary" onPress={() => { void testBackendConnection(); }} />
              </Card>

              <Card style={{ paddingVertical: 6 }}>
                {(modelsStatus && modelsStatus.models.length > 0
                  ? modelsStatus.models.map((m) => {
                      const testSplit = m.metrics.find((s) => s.split_name === 'test');
                      return {
                        id: String(m.id),
                        version: m.version,
                        name: m.name,
                        status:
                          m.status === 'active'
                            ? ('active' as const)
                            : m.status === 'candidate'
                              ? ('candidate' as const)
                              : ('archived' as const),
                        promoted_at: m.training_period_end ?? m.created_at.slice(0, 10),
                        feature_schema: m.feature_schema_version,
                        notes: testSplit
                          ? `Chronological holdout test (${testSplit.evaluation_start} → ${testSplit.evaluation_end}, n=${testSplit.n_observations}): Acc ${((testSplit.accuracy ?? 0) * 100).toFixed(1)}%, F1 ${(testSplit.f1 ?? 0).toFixed(3)}.`
                          : 'Registered model artifact (uncalibrated probability score).',
                      };
                    })
                  : MODEL_VERSION_HISTORY
                ).map((mv, idx) => {
                  const statusBadge =
                    mv.status === 'active'
                      ? { variant: 'low' as const, icon: 'check-circle' as const, label: 'Active' }
                      : mv.status === 'candidate'
                        ? { variant: 'moderate' as const, icon: 'git-pull-request' as const, label: 'Candidate' }
                        : { variant: 'neutral' as const, icon: 'archive' as const, label: 'Archived' };

                  return (
                    <View
                      key={mv.id}
                      style={[
                        styles.versionRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                      ]}
                    >
                      <View style={styles.versionTop}>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
                            {mv.version} · {mv.name}
                          </Text>
                          <Text
                            style={[
                              TYPOGRAPHY.metadata,
                              TABULAR_NUMS,
                              { color: colors.textMuted, marginTop: 2 },
                            ]}
                          >
                            Logged {mv.promoted_at} · Schema: {mv.feature_schema}
                          </Text>
                        </View>
                        <Badge
                          variant={statusBadge.variant}
                          icon={statusBadge.icon}
                          label={statusBadge.label}
                        />
                      </View>
                      <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary, marginTop: 6 }]}>
                        {mv.notes}
                      </Text>
                    </View>
                  );
                })}
              </Card>
            </View>

</>}
{atlasView==='historical'&&<>{/* 4. Similar Historical Cases */}
            <View style={styles.sectionBlock}>
              <SectionHeader
                title="Similar Historical Cases"
                subtitle="Resolved predictions from your account with similar technical features"
              />

              <View style={styles.listGap}>
                {similarLoading && <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>Finding similar cases…</Text>}
                {!similarLoading && similarCases.length === 0 && <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>No earlier resolved predictions are available yet. Save predictions and revisit after their outcomes are known.</Text>}
                {similarCases.map((item) => {
                  const isUp = item.realized_direction === 'UP';
                  return (
                    <Card key={item.id}>
                      <View style={styles.similarTop}>
                        <View style={styles.tickerGroup}>
                          <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
                            {item.ticker}
                          </Text>
                          <Text
                            style={[
                              TYPOGRAPHY.metadata,
                              TABULAR_NUMS,
                              { color: colors.textMuted },
                            ]}
                          >
                            Matched {item.matched_session}
                          </Text>
                        </View>
                        <Badge
                          variant={isUp ? 'low' : 'high'}
                          icon={isUp ? 'trending-up' : 'trending-down'}
                          label={`Next: ${formatSignedPctValue(item.realized_next_return_pct, 2)}`}
                          tabular
                        />
                      </View>

                      <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: 8 }]}>
                        {item.regime_summary}
                      </Text>

                      <Text
                        style={[
                          TYPOGRAPHY.metadata,
                          TABULAR_NUMS,
                          { color: colors.textMuted, marginTop: 6 },
                        ]}
                      >
                        Feature similarity: {formatPercent(item.similarity_score, 0)} · Realized outcome only, not a guarantee
                      </Text>
                    </Card>
                  );
                })}
              </View>
            </View>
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
  titleBlock: {
    marginBottom: 2,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  metricTile: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  tileValue: {
    fontFamily: FONT_FAMILIES.bold,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    marginTop: 4,
  },
  sectionBlock: {
    marginTop: 4,
  },
  listGap: {
    gap: SPACING.cardGap,
  },
  outcomeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tickerGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  divider: {
    height: 1,
    marginVertical: 10,
  },
  versionRow: {
    paddingVertical: 12,
  },
  versionTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  similarTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});
