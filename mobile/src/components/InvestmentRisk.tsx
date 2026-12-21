import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { Card, TextField } from './ui';
import { useTheme } from '../theme/ThemeContext';
import { TYPOGRAPHY } from '../theme/tokens';
import { StockAnalysis } from '../types/finpilot';
import { formatCurrency, formatPercent } from '../utils/finance';
import { assessInvestmentRisk } from '../utils/investmentRisk';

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
  const currency = (value: number) => formatCurrency(value, analysis.currency);

  return (
    <Card style={{ gap: 14 }}>
      <Text style={[TYPOGRAPHY.sectionHeader, { color: colors.textPrimary }]}>Assess your investment risk</Text>
      <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
        See how often a loss on your {analysis.ticker} position would have exceeded your budget in past 20-session scenarios.
      </Text>
      <TextField label={`Cash available to invest (${analysis.currency})`} value={cashInput} onChangeText={setCash} keyboardType="decimal-pad" hint="Exclude money you need for bills, debts, and emergencies." />
      <TextField label={`Proposed investment (${analysis.currency})`} value={buyInput} onChangeText={setBuy} keyboardType="decimal-pad" />
      <TextField label={`Maximum loss you can absorb (${analysis.currency})`} value={budgetInput} onChangeText={setBudget} keyboardType="decimal-pad" hint="Enter 0 if you cannot absorb a loss." />
      <TextField label={`Already invested in ${analysis.ticker} (${analysis.currency}, optional)`} value={holdingInput} onChangeText={setHolding} keyboardType="decimal-pad" hint={existingValue > 0 ? 'Filled from your FinPilot portfolio. Edit to include other accounts.' : 'Enter the current market value across your accounts.'} />
      <View accessibilityLiveRegion="polite" style={{ gap: 8, backgroundColor: colors.accentSoft, borderRadius: 16, padding: 16 }}>
        {overCash ? (
          <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.riskHighText }]}>Over your available cash by {currency(buy - cash)}.</Text>
        ) : canCalculate && history.length >= 20 && result.percentage !== null ? (
          <>
            <Text style={[TYPOGRAPHY.heroMetric, { color: colors.textPrimary }]}>{result.percentage.toFixed(1)}%</Text>
            <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>Historical scenarios over your loss budget</Text>
            <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
              {result.breaches} of {history.length} historical scenarios exceeded your {currency(budget)} loss budget.
            </Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
              Your {currency(buy)} buy plus {currency(holding)} already invested gives a {currency(position)} position. Your {currency(budget)} budget allows a {formatPercent(budget / position, 1)} drop.
            </Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>Largest modeled loss: {currency(result.largestLoss)}.</Text>
          </>
        ) : (
          <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
            {analysis.data_status === 'sample'
              ? 'Verified prices are unavailable. Connect to the backend and refresh this stock to calculate risk.'
              : canCalculate ? 'There is too little completed price history to calculate a percentage.' : 'Enter your available cash, proposed investment, and loss budget to see your assessment.'}
          </Text>
        )}
      </View>
      <View style={{ gap: 6 }}>
        <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>How this percentage is calculated</Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          For each past 20-trading-session window, FinPilot takes the biggest drop from the starting close and applies it to your total position. The percentage is the share of windows where the modeled dollar loss exceeded what you can afford.
        </Text>
        {analysis.sentiment.available && (
          <Text style={[TYPOGRAPHY.bodyStrong, { color: colors.textPrimary }]}>
            {analysis.sentiment.headlines[0]?.provider_id?.startsWith('yahoo:') ? 'Yahoo Finance' : 'Local import'}
            {' · '}{analysis.sentiment.headline_count} headlines · Sentiment score {score?.toFixed(4)}
          </Text>
        )}
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
          {score === null
            ? 'Recent headline sentiment is unavailable. The assessment uses price history and your finances only.'
            : result.stressPercent > 0
              ? `The negative sentiment score increases each modeled loss by ${result.stressPercent}%, capped at the full position value.`
              : 'Current headline sentiment adds no downside adjustment. The historical losses still count in full.'}
        </Text>
        <Text style={[TYPOGRAPHY.metadata, { color: colors.textSecondary }]}>
          The historical windows overlap. This percentage describes past scenarios. Future losses can differ.
        </Text>
      </View>
    </Card>
  );
}
