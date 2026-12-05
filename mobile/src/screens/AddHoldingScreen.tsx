import { Feather } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Card,
  DisclaimerBanner,
  SegmentedControl,
} from '../components/ui';
import { useAppData } from '../context/AppDataContext';
import { SAMPLE_BARS_MAP, WATCHLIST_SEEDS } from '../data/sampleData';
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
import { validateTickerInput } from '../utils/finance';

type Props = NativeStackScreenProps<PortfolioStackParamList, 'AddHolding'>;
type InputMode = 'quantity' | 'weight';

export function AddHoldingScreen({ navigation, route }: Props) {
  const holdingId = route.params?.holdingId;
  const { colors } = useTheme();
  const { holdings, portfolioRisk, barsCache, addOrUpdateHolding } = useAppData();

  const existing = useMemo(
    () => (holdingId ? holdings.find((h) => h.id === holdingId) : undefined),
    [holdingId, holdings],
  );

  const [inputMode, setInputMode] = useState<InputMode>('quantity');
  const [ticker, setTicker] = useState(existing?.ticker ?? '');
  const [quantityText, setQuantityText] = useState(
    existing ? String(existing.quantity) : '',
  );
  const [avgCostText, setAvgCostText] = useState(
    existing ? String(existing.average_cost) : '',
  );
  const [weightText, setWeightText] = useState(
    existing?.target_weight ? String(Math.round(existing.target_weight * 100)) : '',
  );
  const [errors, setErrors] = useState<{
    ticker?: string;
    quantity?: string;
    avgCost?: string;
    weight?: string;
  }>({});
  const [saving, setSaving] = useState(false);

  const estimatedPriceForTicker = (symbol: string): number => {
    const upper = symbol.trim().toUpperCase();
    const cached = barsCache[upper] ?? SAMPLE_BARS_MAP[upper];
    if (cached && cached.length > 0) {
      return cached[cached.length - 1].close;
    }
    return 100;
  };

  const handleSelectQuickTicker = (symbol: string) => {
    setTicker(symbol);
    setErrors((prev) => ({ ...prev, ticker: undefined }));
    if (!avgCostText) {
      const price = estimatedPriceForTicker(symbol);
      setAvgCostText(price.toFixed(2));
    }
  };

  const handleSave = async () => {
    const nextErrors: typeof errors = {};
    const tickerCheck = validateTickerInput(ticker);
    if (!tickerCheck.valid) {
      nextErrors.ticker = tickerCheck.error;
    }

    let finalQty = 0;
    let finalAvgCost = 0;
    let finalTargetWeight: number | undefined;

    if (inputMode === 'quantity') {
      const qty = Number(quantityText);
      if (!quantityText.trim() || Number.isNaN(qty) || qty <= 0) {
        nextErrors.quantity = 'Enter a positive share quantity (e.g., 10 or 2.5).';
      }
      const cost = avgCostText.trim()
        ? Number(avgCostText)
        : estimatedPriceForTicker(tickerCheck.cleaned);
      if (Number.isNaN(cost) || cost <= 0) {
        nextErrors.avgCost = 'Enter a positive average cost per share.';
      }
      finalQty = qty;
      finalAvgCost = cost;
    } else {
      const wtPct = Number(weightText);
      if (!weightText.trim() || Number.isNaN(wtPct) || wtPct <= 0 || wtPct > 100) {
        nextErrors.weight = 'Enter a target weight between 1% and 100%.';
      } else {
        const refClose = estimatedPriceForTicker(tickerCheck.cleaned);
        const basePortfolioVal = Math.max(portfolioRisk.total_estimated_value, 10_000);
        const targetDollarValue = (wtPct / 100) * basePortfolioVal;
        finalQty = Number(Math.max(0.01, targetDollarValue / refClose).toFixed(2));
        finalAvgCost = refClose;
        finalTargetWeight = Number((wtPct / 100).toFixed(4));
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      await addOrUpdateHolding({
        id: existing?.id,
        ticker: tickerCheck.cleaned,
        quantity: finalQty,
        average_cost: finalAvgCost,
        target_weight: finalTargetWeight,
      });
      navigation.goBack();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Card>
            <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
              {existing ? `Edit ${existing.ticker} Position` : 'New Portfolio Holding'}
            </Text>
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 4 }]}>
              Saved locally for portfolio risk diagnostics and long-only optimization.
            </Text>

            {/* Ticker Input */}
            <View style={styles.fieldGroup}>
              <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
                Ticker Symbol
              </Text>
              <TextInput
                value={ticker}
                onChangeText={(t) => {
                  setTicker(t.toUpperCase());
                  setErrors((prev) => ({ ...prev, ticker: undefined }));
                }}
                placeholder="e.g., AAPL"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!existing}
                accessibilityLabel="Ticker symbol"
                style={[
                  TYPOGRAPHY.body,
                  styles.input,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: errors.ticker ? colors.riskHighText : colors.border,
                    color: existing ? colors.textMuted : colors.textPrimary,
                  },
                ]}
              />
              {errors.ticker ? (
                <View style={styles.errorRow}>
                  <Feather name="alert-circle" size={14} color={colors.riskHighText} />
                  <Text style={[TYPOGRAPHY.metadata, { color: colors.riskHighText, flex: 1 }]}>
                    {errors.ticker}
                  </Text>
                </View>
              ) : null}

              {!existing ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                >
                  {WATCHLIST_SEEDS.map((seed) => {
                    const selected = ticker.trim().toUpperCase() === seed.ticker;
                    return (
                      <Pressable
                        key={seed.ticker}
                        accessibilityRole="button"
                        onPress={() => handleSelectQuickTicker(seed.ticker)}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            backgroundColor: selected ? colors.accentSoft : colors.surfaceSubtle,
                            borderColor: selected ? colors.accent : colors.border,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: selected ? colors.accent : colors.textSecondary },
                          ]}
                        >
                          {seed.ticker}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}
            </View>

            {/* Input Mode Selector: Quantity or Target Weight */}
            <View style={styles.fieldGroup}>
              <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary, marginBottom: 6 }]}>
                Position Sizing Method
              </Text>
              <SegmentedControl<InputMode>
                value={inputMode}
                onChange={(next) => {
                  setInputMode(next);
                  setErrors({});
                }}
                options={[
                  { value: 'quantity', label: 'Quantity (Shares)' },
                  { value: 'weight', label: 'Target Weight (%)' },
                ]}
              />
            </View>

            {inputMode === 'quantity' ? (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
                    Share Quantity
                  </Text>
                  <TextInput
                    value={quantityText}
                    onChangeText={(t) => {
                      setQuantityText(t);
                      setErrors((prev) => ({ ...prev, quantity: undefined }));
                    }}
                    placeholder="e.g., 10"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="decimal-pad"
                    accessibilityLabel="Share quantity"
                    style={[
                      TYPOGRAPHY.body,
                      TABULAR_NUMS,
                      styles.input,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: errors.quantity ? colors.riskHighText : colors.border,
                        color: colors.textPrimary,
                      },
                    ]}
                  />
                  {errors.quantity ? (
                    <View style={styles.errorRow}>
                      <Feather name="alert-circle" size={14} color={colors.riskHighText} />
                      <Text style={[TYPOGRAPHY.metadata, { color: colors.riskHighText, flex: 1 }]}>
                        {errors.quantity}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
                    Average Cost (USD)
                  </Text>
                  <TextInput
                    value={avgCostText}
                    onChangeText={(t) => {
                      setAvgCostText(t);
                      setErrors((prev) => ({ ...prev, avgCost: undefined }));
                    }}
                    placeholder="Optional — defaults to last completed close"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="decimal-pad"
                    accessibilityLabel="Average cost in USD"
                    style={[
                      TYPOGRAPHY.body,
                      TABULAR_NUMS,
                      styles.input,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: errors.avgCost ? colors.riskHighText : colors.border,
                        color: colors.textPrimary,
                      },
                    ]}
                  />
                  {errors.avgCost ? (
                    <View style={styles.errorRow}>
                      <Feather name="alert-circle" size={14} color={colors.riskHighText} />
                      <Text style={[TYPOGRAPHY.metadata, { color: colors.riskHighText, flex: 1 }]}>
                        {errors.avgCost}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </>
            ) : (
              <View style={styles.fieldGroup}>
                <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
                  Target Portfolio Weight (%)
                </Text>
                <TextInput
                  value={weightText}
                  onChangeText={(t) => {
                    setWeightText(t);
                    setErrors((prev) => ({ ...prev, weight: undefined }));
                  }}
                  placeholder="e.g., 25"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                  accessibilityLabel="Target portfolio weight percentage"
                  style={[
                    TYPOGRAPHY.body,
                    TABULAR_NUMS,
                    styles.input,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: errors.weight ? colors.riskHighText : colors.border,
                      color: colors.textPrimary,
                    },
                  ]}
                />
                <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 4 }]}>
                  Converts target allocation to equivalent shares using the latest completed close.
                </Text>
                {errors.weight ? (
                  <View style={styles.errorRow}>
                    <Feather name="alert-circle" size={14} color={colors.riskHighText} />
                    <Text style={[TYPOGRAPHY.metadata, { color: colors.riskHighText, flex: 1 }]}>
                      {errors.weight}
                    </Text>
                  </View>
                ) : null}
              </View>
            )}

            <Button
              label={existing ? 'Save Changes' : 'Save Holding'}
              icon="check"
              onPress={handleSave}
              loading={saving}
              fullWidth
              style={{ marginTop: 20 }}
            />
          </Card>

          <DisclaimerBanner />
        </ScrollView>
      </KeyboardAvoidingView>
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
  fieldGroup: {
    marginTop: 16,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 14,
    marginTop: 6,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  chipRow: {
    gap: 8,
    paddingTop: 10,
  },
  chip: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontFamily: FONT_FAMILIES.semiBold,
    fontSize: 13,
    fontWeight: '600',
  },
});
