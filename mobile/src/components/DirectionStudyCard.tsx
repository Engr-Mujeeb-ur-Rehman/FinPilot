import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, SectionHeader } from './ui';
import { useTheme } from '../theme/ThemeContext';
import { TYPOGRAPHY } from '../theme/tokens';
import study from '../data/directionStudy.json';

const pct = (x: number) => (x * 100).toFixed(1) + '%';

export function DirectionStudyCard() {
  const { colors } = useTheme();
  const [index, setIndex] = useState(0);
  const data = study.windows[index];
  return (
    <Card>
      <SectionHeader title="Next-session direction" subtitle="Offline study · 8 stocks · Separate from live results" />
      <View style={styles.tabs}>
        {study.windows.map((item, i) => (
          <Pressable
            key={item.title}
            accessibilityRole="button"
            accessibilityState={{ selected: i === index }}
            onPress={() => setIndex(i)}
            style={[styles.tab, { backgroundColor: i === index ? colors.accent : colors.surfaceSubtle }]}
          >
            <Text style={[TYPOGRAPHY.metadata, styles.center, { color: i === index ? colors.onAccent : colors.textPrimary }]}>
              {item.title}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>{data.start} – {data.end}</Text>
      <Text style={[TYPOGRAPHY.metadata, styles.note, { color: colors.textSecondary }]}>
        {data.sessions} sessions · {data.rows} stock observations
      </Text>
      <View style={styles.row}>
        <Text style={[TYPOGRAPHY.metadata, styles.name, { color: colors.textSecondary }]}>Model</Text>
        {['Accuracy', 'AUC'].map(label => (
          <Text key={label} style={[TYPOGRAPHY.metadata, styles.number, { color: colors.textSecondary }]}>{label}</Text>
        ))}
      </View>
      {data.models.map(item => (
        <View key={item.name} style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
          <Text style={[TYPOGRAPHY.body, styles.name, { color: colors.textPrimary }]}>{item.name}</Text>
          <Text style={[TYPOGRAPHY.bodyStrong, styles.number, { color: colors.textPrimary }]}>{pct(item.accuracy)}</Text>
          <Text style={[TYPOGRAPHY.body, styles.number, { color: colors.textSecondary }]}>{item.auc.toFixed(3)}</Text>
        </View>
      ))}
      <Text style={[TYPOGRAPHY.metadata, styles.note, { color: colors.textSecondary }]}>{data.note}</Text>
      <View style={[styles.callout, { backgroundColor: colors.surfaceSubtle }]}>
        <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>{study.selected} · Research only</Text>
        <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>
          {study.decision}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 6, marginVertical: 12 },
  tab: { flex: 1, minHeight: 44, paddingHorizontal: 3, paddingVertical: 7, justifyContent: 'center', borderRadius: 12 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', paddingVertical: 9, alignItems: 'center' },
  number: { flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  name: { flex: 1.65 },
  note: { marginVertical: 6 },
  callout: { borderRadius: 12, padding: 12, gap: 5, marginTop: 8 },
});
