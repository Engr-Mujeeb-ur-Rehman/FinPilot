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
