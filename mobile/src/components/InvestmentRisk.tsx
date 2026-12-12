import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { Card, TextField } from './ui';
import { useTheme } from '../theme/ThemeContext';
import { TYPOGRAPHY } from '../theme/tokens';
import { StockAnalysis } from '../types/finpilot';
import { formatCurrency } from '../utils/finance';
import { assessInvestmentRisk } from '../utils/investmentRisk';

function amount(text: string): number {
  const value = text.trim();
  return /^\d*(?:[.,]\d{1,2})?$/.test(value) && value
    ? Number(value.replace(',', '.'))
    : NaN;
}

export function InvestmentRisk({ analysis }: { analysis: StockAnalysis }) {
  const { colors } = useTheme();
  const [cashInput, setCash] = useState('');
  const [buyInput, setBuy] = useState('');
  const [budgetInput, setBudget] = useState('');
  const [holdingInput, setHolding] = useState('');
  const cash = amount(cashInput);
  const buy = amount(buyInput);
  const budget = amount(budgetInput);
  const holding = holdingInput.trim() ? amount(holdingInput) : 0;
  const canCalculate = Number.isFinite(buy + budget + cash + holding) && buy > 0;
  const history = analysis.historical_loss_fractions ?? [];
  const score = analysis.sentiment.available ? analysis.sentiment.score : null;
  const position = buy + holding;
  const result = assessInvestmentRisk(history, position, budget, score);
  const currency = (value: number) => formatCurrency(value, analysis.currency);

  return (
    <Card style={{ gap: 12 }}>
      <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>Can I afford this risk?</Text>
      <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
        See how often a loss on your {analysis.ticker} position would have exceeded your budget in past 20-session scenarios.
      </Text>
      <TextField label={`Cash available to invest (${analysis.currency})`} value={cashInput} onChangeText={setCash} keyboardType="decimal-pad" hint="Exclude money you need for bills, debts, and emergencies." />
      <TextField label={`Proposed investment (${analysis.currency})`} value={buyInput} onChangeText={setBuy} keyboardType="decimal-pad" />
      <TextField label={`Maximum loss you can absorb (${analysis.currency})`} value={budgetInput} onChangeText={setBudget} keyboardType="decimal-pad" hint="Enter 0 if you cannot absorb a loss." />
      <TextField label={`Already invested in ${analysis.ticker} (${analysis.currency}, optional)`} value={holdingInput} onChangeText={setHolding} keyboardType="decimal-pad" hint="Enter the current market value across your accounts." />
      <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
        {canCalculate && buy > cash ? (
          <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.riskHighText }]}>Over your available cash by {currency(buy - cash)}.</Text>
        ) : canCalculate && history.length >= 20 && result.percentage !== null ? (
          <>
            <Text style={[TYPOGRAPHY.heroMetric, { color: colors.textPrimary }]}>{result.percentage.toFixed(1)}%</Text>
            <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
              {result.breaches} of {history.length} historical scenarios exceeded your {currency(budget)} loss budget.
            </Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
              Total position {currency(position)} · Largest modeled loss {currency(result.largestLoss)}
            </Text>
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>
              {score === null
                ? 'Headline sentiment is unavailable. This result uses price history and your finances only.'
                : `Headline sentiment applied a ${result.stressPercent}% downside stress adjustment. Favorable sentiment does not reduce historical losses.`}
              {' '}The historical windows overlap. This percentage describes past scenarios and does not predict future losses.
            </Text>
          </>
        ) : (
          <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
            {canCalculate ? 'There is too little completed price history to calculate a percentage.' : 'Enter valid cash, investment, and loss amounts to see your assessment.'}
          </Text>
        )}
      </View>
    </Card>
  );
}
