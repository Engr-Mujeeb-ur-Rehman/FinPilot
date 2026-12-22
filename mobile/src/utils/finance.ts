import {
  HoldingItem,
  PortfolioOptimizationResult,
  PortfolioRiskMetrics,
  RiskTolerance,
  SavedPrediction,
  StockBar,
} from '../types/finpilot';

export const TICKER_REGEX = /^[A-Z]{1,5}$/;

export function validateTickerInput(raw: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) {
    return { valid: false, cleaned, error: 'Enter a ticker symbol (e.g., AAPL, MSFT).' };
  }
  if (!TICKER_REGEX.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: 'Ticker must be 1–5 uppercase letters with no spaces or symbols.',
    };
  }
  return { valid: true, cleaned };
}

export function formatCurrency(value: number, currency = 'USD'): string {
  const prefix = currency === 'USD' ? '$' : `${currency} `;
  return `${prefix}${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPercent(ratio: number, digits = 1, signed = false): string {
  const pct = ratio * 100;
  const sign = signed && pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(digits)}%`;
}

export function formatSignedPctValue(pctValue: number, digits = 2): string {
  const sign = pctValue > 0 ? '+' : '';
  return `${sign}${pctValue.toFixed(digits)}%`;
}

export function nextTradingSession(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  date.setUTCDate(date.getUTCDate() + 1);
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date.toISOString().slice(0, 10);
}

export function isSessionStale(asOfSession: string, staleDays = 5): boolean {
  const parsed = Date.parse(`${asOfSession}T00:00:00Z`);
  if (Number.isNaN(parsed)) return false;
  const diffDays = (Date.now() - parsed) / (1000 * 60 * 60 * 24);
  return diffDays > staleDays;
}

export function computeSMA(closes: number[], period = 20): (number | null)[] {
  return closes.map((_, idx) => {
    if (idx < period - 1) return null;
    let sum = 0;
    for (let j = idx - period + 1; j <= idx; j += 1) {
      sum += closes[j];
    }
    return Number((sum / period).toFixed(2));
  });
}

export function computeEMA(closes: number[], period = 12): (number | null)[] {
  if (closes.length === 0) return [];
  const k = 2 / (period + 1);
  const result: (number | null)[] = new Array(closes.length).fill(null);
  if (closes.length < period) {
    let ema = closes[0];
    result[0] = Number(ema.toFixed(2));
    for (let i = 1; i < closes.length; i += 1) {
      ema = closes[i] * k + ema * (1 - k);
      result[i] = Number(ema.toFixed(2));
    }
    return result;
  }
  let seed = 0;
  for (let i = 0; i < period; i += 1) seed += closes[i];
  let ema = seed / period;
  result[period - 1] = Number(ema.toFixed(2));
  for (let i = period; i < closes.length; i += 1) {
    ema = closes[i] * k + ema * (1 - k);
    result[i] = Number(ema.toFixed(2));
  }
  return result;
}

export function computeRSI(closes: number[], period = 14): (number | null)[] {
  const result: (number | null)[] = new Array(closes.length).fill(null);
  if (!Number.isInteger(period) || period <= 0 || closes.length <= period) return result;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i += 1) {
    const delta = closes[i] - closes[i - 1];
    if (delta >= 0) gains += delta;
    else losses -= delta;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  const rs0 = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result[period] = Number((100 - 100 / (1 + rs0)).toFixed(1));

  for (let i = period + 1; i < closes.length; i += 1) {
    const delta = closes[i] - closes[i - 1];
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? -delta : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    result[i] = Number((100 - 100 / (1 + rs)).toFixed(1));
  }
  return result;
}

export function computeMACD(closes: number[]): {
  macd: (number | null)[];
  signal: (number | null)[];
  histogram: (number | null)[];
} {
  const ema12 = computeEMA(closes, 12);
  const ema26 = computeEMA(closes, 26);
  const macd: (number | null)[] = closes.map((_, i) => {
    const fast = ema12[i];
    const slow = ema26[i];
    if (fast === null || slow === null) return null;
    return Number((fast - slow).toFixed(2));
  });

  const validMacdValues: number[] = [];
  const validIndices: number[] = [];
  macd.forEach((v, idx) => {
    if (v !== null) {
      validMacdValues.push(v);
      validIndices.push(idx);
    }
  });

  const signalOnValid = computeEMA(validMacdValues, 9);
  const signal: (number | null)[] = new Array(closes.length).fill(null);
  const histogram: (number | null)[] = new Array(closes.length).fill(null);

  validIndices.forEach((origIdx, k) => {
    const sig = signalOnValid[k];
    const m = macd[origIdx];
    signal[origIdx] = sig;
    if (sig !== null && m !== null) {
      histogram[origIdx] = Number((m - sig).toFixed(2));
    }
  });

  return { macd, signal, histogram };
}

export function computeDailyReturns(bars: StockBar[]): number[] {
  const returns: number[] = [];
  for (let i = 1; i < bars.length; i += 1) {
    const prev = bars[i - 1].close;
    if (prev > 0) {
      returns.push((bars[i].close - prev) / prev);
    }
  }
  return returns;
}

export interface AssetRiskStats {
  annualizedVolatility: number; // e.g., 0.22 = 22%
  maxDrawdown: number; // e.g., 0.11 = -11% peak-to-trough
  riskTier: 'low' | 'moderate' | 'high';
  riskTierLabel: string;
}

export function computeAssetRiskStats(bars: StockBar[]): AssetRiskStats {
  if (bars.length < 2) {
    return {
      annualizedVolatility: 0.18,
      maxDrawdown: 0,
      riskTier: 'moderate',
      riskTierLabel: 'Moderate Vol',
    };
  }

  const returns = computeDailyReturns(bars);
  const mean = returns.reduce((sum, r) => sum + r, 0) / Math.max(returns.length, 1);
  const variance =
    returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / Math.max(returns.length - 1, 1);
  const annualizedVolatility = Number(Math.sqrt(Math.max(variance, 0) * 252).toFixed(4));

  let peak = bars[0].close;
  let maxDd = 0;
  for (const bar of bars) {
    if (bar.close > peak) peak = bar.close;
    if (peak > 0) {
      const dd = (peak - bar.close) / peak;
      if (dd > maxDd) maxDd = dd;
    }
  }

  const riskTier: 'low' | 'moderate' | 'high' =
    annualizedVolatility < 0.18 ? 'low' : annualizedVolatility <= 0.28 ? 'moderate' : 'high';
  const riskTierLabel =
    riskTier === 'low' ? 'Low Vol' : riskTier === 'moderate' ? 'Moderate Vol' : 'High Vol';

  return {
    annualizedVolatility,
    maxDrawdown: Number(maxDd.toFixed(4)),
    riskTier,
    riskTierLabel,
  };
}

export function getRiskToleranceTargetVol(riskTolerance: RiskTolerance): {
  targetMaxVol: number;
  label: string;
} {
  if (riskTolerance === 'conservative') {
    return { targetMaxVol: 0.14, label: 'Conservative (≤14%)' };
  }
  if (riskTolerance === 'moderate') {
    return { targetMaxVol: 0.20, label: 'Moderate (≤20%)' };
  }
  return { targetMaxVol: 0.28, label: 'Aggressive (≤28%)' };
}

export function evaluateVolatilityAgainstProfile(
  annualizedVol: number,
  riskTolerance: RiskTolerance,
): {
  status: 'low' | 'moderate' | 'high';
  label: string;
  targetMaxVol: number;
} {
  const { targetMaxVol } = getRiskToleranceTargetVol(riskTolerance);
  if (annualizedVol <= targetMaxVol) {
    return { status: 'low', label: 'Within Risk Band', targetMaxVol };
  }
  if (annualizedVol <= targetMaxVol + 0.06) {
    return { status: 'moderate', label: 'Above Target Band', targetMaxVol };
  }
  return { status: 'high', label: 'Exceeds Tolerance', targetMaxVol };
}

export function classifyConcentration(maxWeight: number, holdingsCount: number): {
  level: 'low' | 'moderate' | 'high';
  label: string;
} {
  if (holdingsCount <= 1 || maxWeight >= 0.45) {
    return { level: 'high', label: 'High Concentration' };
  }
  if (maxWeight >= 0.30) {
    return { level: 'moderate', label: 'Moderate Concentration' };
  }
  return { level: 'low', label: 'Diversified' };
}

function buildCovarianceMatrix(returnSeriesList: number[][]): number[][] {
  const n = returnSeriesList.length;
  const minLen = Math.min(...returnSeriesList.map((r) => r.length));
  if (minLen < 2) {
    return Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? 0.0004 : 0.0001)),
    );
  }

  const aligned = returnSeriesList.map((r) => r.slice(r.length - minLen));
  const means = aligned.map((series) => series.reduce((a, b) => a + b, 0) / minLen);

  const cov: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    for (let j = i; j < n; j += 1) {
      let sum = 0;
      for (let t = 0; t < minLen; t += 1) {
        sum += (aligned[i][t] - means[i]) * (aligned[j][t] - means[j]);
      }
      const val = sum / (minLen - 1);
      cov[i][j] = val;
      cov[j][i] = val;
    }
  }
  return cov;
}

function portfolioAnnualizedVol(weights: number[], covMatrix: number[][], annualization = 252): number {
  let variance = 0;
  for (let i = 0; i < weights.length; i += 1) {
    for (let j = 0; j < weights.length; j += 1) {
      variance += weights[i] * weights[j] * covMatrix[i][j];
    }
  }
  return Math.sqrt(Math.max(variance, 0) * annualization);
}

/**
 * Projects a weight vector onto the bounded simplex:
 * sum(w_i) = 1, 0 <= w_i <= maxCap
 */
function projectToBoundedSimplex(weights: number[], maxCap: number): number[] {
  const n = weights.length;
  let low = Math.min(...weights) - maxCap - 1;
  let high = Math.max(...weights) + 1;

  for (let iter = 0; iter < 50; iter += 1) {
    const mid = (low + high) / 2;
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      sum += Math.max(0, Math.min(maxCap, weights[i] - mid));
    }
    if (sum > 1) {
      low = mid;
    } else {
      high = mid;
    }
  }
  const tau = (low + high) / 2;
  const projected = weights.map((w) => Math.max(0, Math.min(maxCap, w - tau)));
  const total = projected.reduce((a, b) => a + b, 0) || 1;
  return projected.map((w) => w / total);
}

export function computePortfolioRisk(
  holdings: HoldingItem[],
  barsByTicker: Record<string, StockBar[]>,
  asOfSession: string,
  dataStatus: 'provider' | 'cached' | 'sample',
): PortfolioRiskMetrics {
  if (holdings.length === 0) {
    return {
      as_of_session: asOfSession,
      lookback_sessions: 60,
      frequency: 'Daily completed close (252d annualized)',
      annualized_volatility: 0,
      max_single_asset_weight: 0,
      concentration_level: 'low',
      concentration_label: 'No Holdings',
      total_estimated_value: 0,
      holdings_weights: [],
      data_status: dataStatus,
    };
  }

  const valued = holdings.map((h) => {
    const bars = barsByTicker[h.ticker] ?? [];
    const lastClose = bars.length > 0 ? bars[bars.length - 1].close : h.average_cost;
    const marketValue = Math.max(h.quantity * lastClose, 0);
    return { holding: h, lastClose, marketValue, bars };
  });

  const totalValue = valued.reduce((sum, item) => sum + item.marketValue, 0);
  const weights = valued.map((item) =>
    totalValue > 0 ? item.marketValue / totalValue : 1 / valued.length,
  );
  const maxWeight = Math.max(...weights);
  const returnsList = valued.map((item) => computeDailyReturns(item.bars));
  const cov = buildCovarianceMatrix(returnsList);
  const annualizedVol = portfolioAnnualizedVol(weights, cov, 252);
  const concentration = classifyConcentration(maxWeight, holdings.length);
  const minLookback = Math.max(
    10,
    Math.min(...valued.map((v) => v.bars.length || 60)),
  );

  return {
    as_of_session: asOfSession,
    lookback_sessions: minLookback,
    frequency: 'Daily completed close (252d annualized)',
    annualized_volatility: Number(annualizedVol.toFixed(4)),
    max_single_asset_weight: Number(maxWeight.toFixed(4)),
    concentration_level: concentration.level,
    concentration_label: concentration.label,
    total_estimated_value: Number(totalValue.toFixed(2)),
    holdings_weights: valued.map((item, idx) => ({
      ticker: item.holding.ticker,
      weight: weights[idx],
      market_value: Number(item.marketValue.toFixed(2)),
      last_close: item.lastClose,
    })),
    data_status: dataStatus,
  };
}

export function getRiskMaxWeightCap(riskTolerance: RiskTolerance, _holdingsCount = 0): number {
  return riskTolerance === 'conservative' ? 0.30 : riskTolerance === 'moderate' ? 0.40 : 0.60;
}

export function optimizePortfolioLongOnly(
  holdings: HoldingItem[],
  barsByTicker: Record<string, StockBar[]>,
  riskTolerance: RiskTolerance,
  asOfSession: string,
  cap?: number,
): PortfolioOptimizationResult {
  const n = holdings.length;
  if (n < 2) {
    const singleTicker = holdings[0]?.ticker;
    const risk = computePortfolioRisk(holdings, barsByTicker, asOfSession, 'sample');
    return {
      status: 'infeasible',
      reason:
        n === 0
          ? 'Add at least 2 holdings to run constrained risk optimization.'
          : `Only 1 holding (${singleTicker}) is present. Add at least one more ticker to diversify portfolio variance.`,
      max_single_asset_weight_cap: 1,
      current_volatility: risk.annualized_volatility,
      suggested_volatility: risk.annualized_volatility,
      current_max_weight: risk.max_single_asset_weight,
      suggested_max_weight: risk.max_single_asset_weight,
      current_concentration: risk.concentration_label,
      suggested_concentration: risk.concentration_label,
      suggested_weights: risk.holdings_weights.map((h) => ({
        ticker: h.ticker,
        current_weight: h.weight,
        suggested_weight: h.weight,
      })),
      lookback_sessions: risk.lookback_sessions,
      as_of_session: asOfSession,
    };
  }

  const maxCap = cap ?? getRiskMaxWeightCap(riskTolerance, n);
  const risk = computePortfolioRisk(holdings, barsByTicker, asOfSession, 'sample');
  if (n * maxCap < 1 - 1e-9) {
    return {
      status: 'infeasible',
      reason: `Infeasible constraint: ${n} holdings × ${Math.round(maxCap * 100)}% max cap = ${Math.round(n * maxCap * 100)}% (< 100%). Add more assets or choose a higher risk cap.`,
      max_single_asset_weight_cap: maxCap,
      current_volatility: risk.annualized_volatility,
      suggested_volatility: risk.annualized_volatility,
      current_max_weight: risk.max_single_asset_weight,
      suggested_max_weight: risk.max_single_asset_weight,
      current_concentration: risk.concentration_label,
      suggested_concentration: risk.concentration_label,
      suggested_weights: risk.holdings_weights.map((h) => ({
        ticker: h.ticker,
        current_weight: h.weight,
        suggested_weight: h.weight,
      })),
      lookback_sessions: risk.lookback_sessions,
      as_of_session: asOfSession,
    };
  }
  const currentWeights = risk.holdings_weights.map((h) => h.weight);
  const returnsList = holdings.map((h) => computeDailyReturns(barsByTicker[h.ticker] ?? []));
  const cov = buildCovarianceMatrix(returnsList);

  // Projected gradient descent minimizing w^T * Sigma * w on bounded long-only simplex
  let w = new Array(n).fill(1 / n);
  const stepSize = 15;
  for (let iter = 0; iter < 300; iter += 1) {
    const grad = new Array(n).fill(0);
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        grad[i] += 2 * cov[i][j] * w[j];
      }
    }
    const next = w.map((val, i) => val - stepSize * grad[i]);
    w = projectToBoundedSimplex(next, maxCap);
  }

  // Round to 4 decimals and adjust largest weight so weights sum to exactly 1.0000
  const rounded = w.map((v) => Number(v.toFixed(4)));
  const diff = Number((1 - rounded.reduce((a, b) => a + b, 0)).toFixed(4));
  const maxIdx = rounded.indexOf(Math.max(...rounded));
  rounded[maxIdx] = Number((rounded[maxIdx] + diff).toFixed(4));

  const suggestedVol = portfolioAnnualizedVol(rounded, cov, 252);
  const suggestedMaxWeight = Math.max(...rounded);
  const suggestedConc = classifyConcentration(suggestedMaxWeight, n);

  return {
    status: 'optimal',
    max_single_asset_weight_cap: maxCap,
    current_volatility: risk.annualized_volatility,
    suggested_volatility: Number(suggestedVol.toFixed(4)),
    current_max_weight: risk.max_single_asset_weight,
    suggested_max_weight: Number(suggestedMaxWeight.toFixed(4)),
    current_concentration: risk.concentration_label,
    suggested_concentration: suggestedConc.label,
    suggested_weights: holdings.map((h, i) => ({
      ticker: h.ticker,
      current_weight: currentWeights[i],
      suggested_weight: rounded[i],
    })),
    lookback_sessions: risk.lookback_sessions,
    as_of_session: asOfSession,
  };
}

export function computeResolvedMetrics(predictions: SavedPrediction[]): {
  resolvedCount: number;
  pendingCount: number;
  accuracy: number | null;
  f1Score: number | null;
} {
  const resolved = predictions.filter((p) => p.outcome_status !== 'pending');
  const pendingCount = predictions.length - resolved.length;
  if (resolved.length === 0) {
    return { resolvedCount: 0, pendingCount, accuracy: null, f1Score: null };
  }

  let correct = 0;
  let tp = 0;
  let fp = 0;
  let fn = 0;

  for (const p of resolved) {
    if (p.outcome_status === 'correct') correct += 1;
    const predUp = p.direction === 'UP';
    const actualUp = p.realized_direction === 'UP';
    if (predUp && actualUp) tp += 1;
    else if (predUp && !actualUp) fp += 1;
    else if (!predUp && actualUp) fn += 1;
  }

  const accuracy = correct / resolved.length;
  const denom = 2 * tp + fp + fn;
  const f1Score = denom > 0 ? (2 * tp) / denom : 0;

  return {
    resolvedCount: resolved.length,
    pendingCount,
    accuracy: Number(accuracy.toFixed(4)),
    f1Score: Number(f1Score.toFixed(4)),
  };
}
