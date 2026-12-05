import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import { useTheme } from '../../theme/ThemeContext';
import { FONT_FAMILIES, TABULAR_NUMS, TYPOGRAPHY } from '../../theme/tokens';
import { RiskTolerance } from '../../types/finpilot';
import {
  evaluateVolatilityAgainstProfile,
  formatPercent,
  getRiskToleranceTargetVol,
} from '../../utils/finance';
import { Badge } from '../ui/Badge';

interface RiskGaugeProps {
  annualizedVolatility: number; // e.g., 0.21
  riskTolerance: RiskTolerance;
  title?: string;
  empty?: boolean;
}

const SCALE_MAX = 0.45; // 45% annualized volatility cap on gauge

export function RiskGauge({
  annualizedVolatility,
  riskTolerance,
  title = 'Annualized Volatility vs. Risk Band',
  empty = false,
}: RiskGaugeProps) {
  const { colors } = useTheme();
  const evaluation = evaluateVolatilityAgainstProfile(annualizedVolatility, riskTolerance);
  const profileMeta = getRiskToleranceTargetVol(riskTolerance);

  const clampedVal = Math.max(0, Math.min(SCALE_MAX, annualizedVolatility));
  const valueRatio = clampedVal / SCALE_MAX;
  const targetRatio = Math.min(1, profileMeta.targetMaxVol / SCALE_MAX);

  const viewWidth = 300;
  const lowEnd = Math.round((0.18 / SCALE_MAX) * viewWidth);
  const modEnd = Math.round((0.28 / SCALE_MAX) * viewWidth);
  const markerX = Math.max(8, Math.min(viewWidth - 8, Math.round(valueRatio * viewWidth)));
  const targetX = Math.max(8, Math.min(viewWidth - 8, Math.round(targetRatio * viewWidth)));

  const markerColor =
    evaluation.status === 'low'
      ? colors.riskLowText
      : evaluation.status === 'moderate'
        ? colors.riskModText
        : colors.riskHighText;

  const badgeIcon =
    evaluation.status === 'low'
      ? 'shield'
      : evaluation.status === 'moderate'
        ? 'alert-circle'
        : 'alert-triangle';

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted }]}>{title}</Text>
          <Text style={[TYPOGRAPHY.heroMetric, { color: colors.textPrimary, marginTop: 2 }]}>
            {empty ? '—' : formatPercent(annualizedVolatility, 1)}
          </Text>
        </View>

        <Badge
          variant={empty ? 'neutral' : evaluation.status}
          icon={empty ? 'layers' : badgeIcon}
          label={empty ? 'No Data' : evaluation.label}
        />
      </View>

      {/* Institutional 3-zone volatility meter with target tolerance tick */}
      <View style={styles.gaugeWrap}>
        <Svg width="100%" height={34} viewBox={`0 0 ${viewWidth} 34`} preserveAspectRatio="none">
          {/* Low vol zone (0–18%) */}
          <Rect x={0} y={12} width={lowEnd - 1} height={10} rx={3} fill={colors.riskLowFill} />
          {/* Moderate vol zone (18–28%) */}
          <Rect
            x={lowEnd + 1}
            y={12}
            width={modEnd - lowEnd - 2}
            height={10}
            rx={2}
            fill={colors.riskModFill}
          />
          {/* High vol zone (28–45%) */}
          <Rect
            x={modEnd + 1}
            y={12}
            width={viewWidth - modEnd - 1}
            height={10}
            rx={3}
            fill={colors.riskHighFill}
          />

          {/* User's Risk Tolerance target cap tick */}
          <Line
            x1={targetX}
            y1={5}
            x2={targetX}
            y2={29}
            stroke={colors.textPrimary}
            strokeWidth={1.5}
            strokeDasharray="3,2"
          />

          {/* Current volatility position marker */}
          {!empty ? (
            <>
              <Circle cx={markerX} cy={17} r={7} fill={colors.surface} stroke={markerColor} strokeWidth={2.5} />
              <Circle cx={markerX} cy={17} r={3} fill={markerColor} />
            </>
          ) : null}
        </Svg>
      </View>

      <View style={styles.scaleRow}>
        <Text style={[TYPOGRAPHY.metadata, TABULAR_NUMS, { color: colors.textMuted }]}>
          0% Low
        </Text>
        <Text
          style={[
            TYPOGRAPHY.metadata,
            TABULAR_NUMS,
            { color: colors.textSecondary, fontFamily: FONT_FAMILIES.semiBold, fontWeight: '600' },
          ]}
        >
          Target: {profileMeta.label}
        </Text>
        <Text style={[TYPOGRAPHY.metadata, TABULAR_NUMS, { color: colors.textMuted }]}>
          45%+ High
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  gaugeWrap: {
    marginTop: 10,
  },
  scaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
});
