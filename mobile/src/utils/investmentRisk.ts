/** Share of historical scenarios in which the combined position exceeds the loss budget. */
export function assessInvestmentRisk(
  lossFractions: readonly number[],
  position: number,
  lossBudget: number,
  sentimentScore: number | null,
) {
  const stress = 1 + 0.5 * Math.max(0, -(sentimentScore ?? 0));
  const losses = lossFractions.map((loss) => Math.min(1, loss * stress) * position);
  const breaches = losses.filter((loss) => Math.round(loss * 100) > Math.round(lossBudget * 100)).length;
  return {
    breaches,
    percentage: losses.length ? 100 * breaches / losses.length : null,
    largestLoss: losses.length ? Math.max(...losses) : 0,
    stressPercent: Number(((stress - 1) * 100).toFixed(3)),
  };
}

/** Explain the observed frequency without implying a forecast or a safe investment. */
export function explainLossLimit(breaches: number, total: number, limit: string) {
  if (total <= 0) return 'There isn’t enough price history to check your risk yet.';
  if (breaches === 0) {
    return `None of the ${total} periods we checked showed a loss above ${limit}. You could still lose more than that in the future.`;
  }
  if (breaches === total) {
    return `Losses went over ${limit} in all ${total} periods we checked. Future losses may differ.`;
  }
  return `You could lose more than ${limit}. Losses went over that limit in ${breaches} of the ${total} periods we checked.`;
}

export function explainNewsEffect(score: number | null, extraPeriods: number) {
  if (score === null) return 'We couldn’t use recent news. This check uses past prices and the amounts you entered.';
  if (score >= 0) return 'The news didn’t change your result. Even good news can’t rule out a loss.';
  if (extraPeriods === 0) {
    return 'We allowed for bigger losses because of negative news. The percentage stayed the same.';
  }
  return `Negative news raised the estimate. Losses went over your limit in ${extraPeriods} more ${extraPeriods === 1 ? 'period' : 'periods'}.`;
}

export function newsTone(label: 'Bullish' | 'Bearish' | 'Neutral') {
  return label === 'Bullish' ? 'Positive' : label === 'Bearish' ? 'Negative' : 'Neutral';
}
