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
  FormAlert,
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
    existing ? String(Math.round((portfolioRisk.holdings_weights.find(h=>h.ticker===existing.ticker)?.weight??existing.target_weight??0)*100)) : '',
  );
  const [errors, setErrors] = useState<{
    ticker?: string;
    quantity?: string;
    avgCost?: string;
    weight?: string;
  }>({});
  const [saveError,setSaveError]=useState<string|null>(null);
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
        const currentPosition = portfolioRisk.holdings_weights.find(h => h.ticker === tickerCheck.cleaned);
        const refClose = currentPosition?.last_close || estimatedPriceForTicker(tickerCheck.cleaned);
        const previousValue = existing ? (currentPosition?.market_value ?? existing.quantity * refClose) : 0;
        const otherHoldingsValue = Math.max(0, portfolioRisk.total_estimated_value - previousValue);
        const requestedWeight = wtPct / 100;
        if (otherHoldingsValue <= 0 && requestedWeight < 1) { nextErrors.weight = 'Add another holding before setting a partial portfolio weight.'; }
        if (otherHoldingsValue > 0 && requestedWeight >= 1) { nextErrors.weight = '100% requires removing all other holdings first.'; }
        const targetDollarValue = requestedWeight >= 1 ? Math.max(otherHoldingsValue, previousValue, 10000) : requestedWeight * otherHoldingsValue / (1 - requestedWeight);
        finalQty = Number(Math.max(0.01, targetDollarValue / refClose).toFixed(2));
        finalAvgCost = existing?.average_cost ?? refClose;
        finalTargetWeight = Number((wtPct / 100).toFixed(4));
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaveError(null);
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
    } catch(e) {setSaveError(e instanceof Error?e.message:'Could not save your holding. Your entries are still here. Please try again.');} finally {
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
          {saveError&&<FormAlert variant="error" message={saveError}/>}
          <Card style={{backgroundColor:colors.background,padding:0}}>
            <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>
              {existing ? `Edit ${existing.ticker} Position` : 'New Portfolio Holding'}
            </Text>
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 4 }]}>
              Add your position to track allocation and portfolio risk.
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
                  TYPOGRAPHY.body, {fontSize:16},
                  styles.input,
                  {
                    backgroundColor: colors.surface,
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
                        backgroundColor: colors.surface,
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
                        backgroundColor: colors.surface,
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
                      backgroundColor: colors.surface,
                      borderColor: errors.weight ? colors.riskHighText : colors.border,
                      color: colors.textPrimary,
                    },
                  ]}
                />
                <Text style={[TYPOGRAPHY.metadata, { color: colors.textMuted, marginTop: 4 }]}>
                  {(() => { const requested=Number(weightText)/100; const currentPosition=portfolioRisk.holdings_weights.find(h=>h.ticker===ticker.trim().toUpperCase()); const refClose=currentPosition?.last_close||estimatedPriceForTicker(ticker); const others=Math.max(0,portfolioRisk.total_estimated_value-(existing?(currentPosition?.market_value??existing.quantity*refClose):0)); if(!Number.isFinite(requested)||requested<=0||requested>=1||others<=0)return 'Enter a target to preview the equivalent shares. No trades are placed.'; const qty=(requested*others/(1-requested)/refClose).toFixed(2); return `Approximately ${qty} shares at ${refClose.toFixed(2)} last close. Average cost stays ${(existing?.average_cost??refClose).toFixed(2)}.`; })()}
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
    minHeight: 52,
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
