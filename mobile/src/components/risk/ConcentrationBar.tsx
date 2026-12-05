import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { useTheme } from '../../theme/ThemeContext';
import { FONT_FAMILIES, TABULAR_NUMS, TYPOGRAPHY } from '../../theme/tokens';
import { formatPercent } from '../../utils/finance';

export interface AllocationSegment {
  ticker: string;
  weight: number; // 0..1
}

interface ConcentrationBarProps {
  segments: AllocationSegment[];
  capThreshold: number; // e.g., 0.35, 0.50, 0.65
}

export function ConcentrationBar({ segments, capThreshold }: ConcentrationBarProps) {
  const { colors, isDark } = useTheme();
  const sorted = [...segments].sort((a, b) => b.weight - a.weight);

  // Calm institutional tonal palette (85%+ neutral, single-asset accent only for top position)
  const palette = isDark
    ? ['#34D399', '#71717A', '#52525B', '#3F3F46', '#27272A']
    : ['#14532D', '#52525B', '#71717A', '#A1A1AA', '#D4D4D8'];

  const viewWidth = 300;
  const capX = Math.max(8, Math.min(viewWidth - 8, Math.round(capThreshold * viewWidth)));

  let cursor = 0;
  const rects = sorted.map((seg, idx) => {
    const segWidth = Math.max(2, Math.round(seg.weight * viewWidth));
    const x = cursor;
    cursor += segWidth;
    const isOverCap = idx === 0 && seg.weight > capThreshold;
    const fill = isOverCap ? colors.riskModText : palette[idx % palette.length];
    return { ...seg, x, width: Math.max(1, segWidth - 1.5), fill };
  });

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>
          Exposure Distribution
        </Text>
        <Text style={[TYPOGRAPHY.metadata, TABULAR_NUMS, { color: colors.textMuted }]}>
          Profile cap: {formatPercent(capThreshold, 0)}
        </Text>
      </View>

      <View style={styles.barWrap}>
        <Svg width="100%" height={24} viewBox={`0 0 ${viewWidth} 24`} preserveAspectRatio="none">
          <Rect x={0} y={7} width={viewWidth} height={10} rx={5} fill={colors.surfaceSubtle} />
          {rects.map((item) => (
            <Rect
              key={item.ticker}
              x={item.x}
              y={7}
              width={item.width}
              height={10}
              rx={2}
              fill={item.fill}
            />
          ))}
          {/* Single-asset concentration cap line */}
          <Line
            x1={capX}
            y1={2}
            x2={capX}
            y2={22}
            stroke={colors.textPrimary}
            strokeWidth={1.5}
            strokeDasharray="3,2"
          />
        </Svg>
      </View>

      <View style={styles.legendWrap}>
        {rects.map((item) => (
          <View key={item.ticker} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: item.fill }]} />
            <Text
              style={[
                TYPOGRAPHY.metadata,
                TABULAR_NUMS,
                { color: colors.textPrimary, fontFamily: FONT_FAMILIES.semiBold, fontWeight: '600' },
              ]}
            >
              {item.ticker}
            </Text>
            <Text style={[TYPOGRAPHY.metadata, TABULAR_NUMS, { color: colors.textMuted }]}>
              {formatPercent(item.weight, 1)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  barWrap: {
    marginTop: 4,
  },
  legendWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 6,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
