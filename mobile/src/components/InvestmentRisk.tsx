import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card, TextField } from './ui';
import { useTheme } from '../theme/ThemeContext';
import { TYPOGRAPHY } from '../theme/tokens';
import { StockAnalysis } from '../types/finpilot';
import { formatCurrency } from '../utils/finance';
import { assessInvestmentRisk, explainLossLimit, explainNewsEffect } from '../utils/investmentRisk';

function amount(text: string): number {
  const value = text.trim();
  return /^\d*(?:[.,]\d{1,2})?$/.test(value) && value
    ? Number(value.replace(',', '.'))
    : NaN;
}

export function InvestmentRisk({ analysis, existingValue = 0 }: { analysis: StockAnalysis; existingValue?: number }) {
  const { colors } = useTheme();
  const [cashInput, setCash] = useState('');
  const [buyInput, setBuy] = useState('');
  const [budgetInput, setBudget] = useState('');
  const [holdingOverride, setHolding] = useState<string>();
  const holdingInput = holdingOverride ?? (existingValue > 0 ? existingValue.toFixed(2) : '');
  const cash = amount(cashInput);
  const buy = amount(buyInput);
  const budget = amount(budgetInput);
  const holding = holdingInput.trim() ? amount(holdingInput) : 0;
  const canCalculate = Number.isFinite(buy + budget + cash + holding) && buy > 0;
  const overCash = Number.isFinite(cash + buy) && buy > cash;
  const history = analysis.historical_loss_fractions ?? [];
  const score = analysis.sentiment.available ? analysis.sentiment.score : null;
  const position = buy + holding;
  const result = assessInvestmentRisk(history, position, budget, score);
  const [details, setDetails] = useState(false);
  const ready = canCalculate && !overCash && history.length >= 20 && analysis.data_status !== 'sample';
  const beforeNews = ready && score !== null && score < 0
    ? assessInvestmentRisk(history, position, budget, null).breaches
    : result.breaches;
  const currency = (value: number) => formatCurrency(value, analysis.currency);

  return (
    <Card style={{ gap: 14 }}>
      <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>How risky is this investment?</Text>
      <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
        Check how often a drop in {analysis.ticker} would have cost you more than you can afford to lose.
      </Text>
      <TextField label={`Money available to invest (${analysis.currency})`} value={cashInput} onChangeText={setCash} keyboardType="decimal-pad" hint="Leave out money for bills and emergencies." />
      <TextField label={`How much do you want to invest? (${analysis.currency})`} value={buyInput} onChangeText={setBuy} keyboardType="decimal-pad" />
      <TextField label={`How much can you afford to lose? (${analysis.currency})`} value={budgetInput} onChangeText={setBudget} keyboardType="decimal-pad" hint="Enter 0 if you can’t afford any loss." />
      <TextField label={`Already invested in ${analysis.ticker} (${analysis.currency}, optional)`} value={holdingInput} onChangeText={setHolding} keyboardType="decimal-pad" hint={existingValue > 0 ? 'We used your portfolio. You can add what you own elsewhere.' : 'Leave this blank if you don’t own this stock.'} />
      <View accessibilityLiveRegion="polite" style={{ gap: 8, backgroundColor: colors.accentSoft, borderRadius: 16, padding: 16 }}>
        {overCash ? (
          <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.riskHighText }]}>
            You’re {currency(buy - cash)} short. You have {currency(cash)} available. Enter a smaller amount to check your risk.
          </Text>
        ) : ready && result.percentage !== null ? (
          <>
            <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
              {budget === 0 ? 'Risk of losing any money' : `Risk of losing more than ${currency(budget)}`}
            </Text>
            <Text style={[TYPOGRAPHY.heroMetric, { color: colors.textPrimary }]}>{result.percentage.toFixed(1)}%
              <Text style={TYPOGRAPHY.bodyStrong}> of past periods</Text>
            </Text>
            <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
              {explainLossLimit(result.breaches, history.length, currency(budget))}
            </Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
              The biggest loss we found for a {currency(position)} investment was {currency(result.largestLoss)}.
            </Text>
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>
              Each period covers 20 trading days. Future losses could be larger or smaller.
            </Text>
          </>
        ) : (
          <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
            {analysis.data_status === 'sample'
              ? 'We couldn’t get real prices. Check your connection and pull down to try again.'
              : canCalculate ? 'There isn’t enough price history to check this stock yet.'
              : buy === 0 ? 'Enter an investment amount greater than zero.'
              : 'Fill in the first three amounts to see your risk.'}
          </Text>
        )}
      </View>
      {ready && (
        <View style={{ gap: 8 }}>
          <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>Did the news change your risk?</Text>
          <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
            {explainNewsEffect(score, result.breaches - beforeNews)}
          </Text>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: details }}
            onPress={() => setDetails(value => !value)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
              {details ? 'Hide details −' : 'How we worked this out +'}
            </Text>
          </Pressable>
          {details && (
            <View style={{ gap: 8 }}>
              <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                {holding > 0
                  ? `We added your planned ${currency(buy)} investment to the ${currency(holding)} you already own. `
                  : `We used your planned investment of ${currency(buy)}. `}
                We looked at the biggest drop over the next 20 trading days after each starting date. Some periods share the same days.
              </Text>
              {score !== null && (
                <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                  We checked {analysis.sentiment.headline_count} {analysis.sentiment.headline_count === 1 ? 'headline' : 'headlines'}.
                  {result.stressPercent > 0 ? ` We increased each estimated loss by ${result.stressPercent}%, up to the amount invested.` : ' We left the losses unchanged.'}
                  {' '}See Factors for the news stories.
                </Text>
              )}
            </View>
          )}
        </View>
      )}
    </Card>
  );
}
