import {
  HoldingItem,
  ModelVersionRecord,
  NewsHeadline,
  SavedPrediction,
  ShapDriver,
  SimilarHistoricalCase,
  StockAnalysis,
  StockBar,
  StockSummary,
} from '../types/finpilot';
import { computeEMA, computeMACD, computeRSI, computeSMA, nextTradingSession } from '../utils/finance';

export interface WatchlistSeed {
  ticker: string;
  companyName: string;
  sector: string;
  basePrice: number;
  drift: number;
  volatility: number;
  seed: number;
  probUp: number;
  hasNews: boolean;
}

export const WATCHLIST_SEEDS: WatchlistSeed[] = [
  {
    ticker: 'AAPL',
    companyName: 'Apple Inc.',
    sector: 'Technology',
    basePrice: 224.8,
    drift: 0.0008,
    volatility: 0.014,
    seed: 11,
    probUp: 0.61,
    hasNews: true,
  },
  {
    ticker: 'MSFT',
    companyName: 'Microsoft Corporation',
    sector: 'Technology',
    basePrice: 428.5,
    drift: 0.0007,
    volatility: 0.013,
    seed: 23,
    probUp: 0.58,
    hasNews: true,
  },
  {
    ticker: 'NVDA',
    companyName: 'NVIDIA Corporation',
    sector: 'Semiconductors',
    basePrice: 136.4,
    drift: 0.0012,
    volatility: 0.025,
    seed: 37,
    probUp: 0.44,
    hasNews: true,
  },
  {
    ticker: 'JNJ',
    companyName: 'Johnson & Johnson',
    sector: 'Healthcare',
    basePrice: 158.2,
    drift: 0.0003,
    volatility: 0.009,
    seed: 51,
    probUp: 0.54,
    hasNews: false,
  },
  {
    ticker: 'JPM',
    companyName: 'JPMorgan Chase & Co.',
    sector: 'Financials',
    basePrice: 231.9,
    drift: 0.0006,
    volatility: 0.012,
    seed: 67,
    probUp: 0.57,
    hasNews: true,
  },
  {
    ticker: 'VOO',
    companyName: 'Vanguard S&P 500 ETF',
    sector: 'Broad Market ETF',
    basePrice: 548.1,
    drift: 0.0005,
    volatility: 0.0085,
    seed: 83,
    probUp: 0.56,
    hasNews: false,
  },
  {
    ticker: 'AMZN',
    companyName: 'Amazon.com, Inc.',
    sector: 'Consumer Discretionary',
    basePrice: 206.4,
    drift: 0.0009,
    volatility: 0.017,
    seed: 97,
    probUp: 0.47,
    hasNews: true,
  },
  {
    ticker: 'PG',
    companyName: 'Procter & Gamble Co.',
    sector: 'Consumer Staples',
    basePrice: 169.3,
    drift: 0.0002,
    volatility: 0.008,
    seed: 113,
    probUp: 0.52,
    hasNews: false,
  },
];

export const COMPANY_LOOKUP: Record<string, { companyName: string; sector: string }> =
  WATCHLIST_SEEDS.reduce(
    (acc, item) => {
      acc[item.ticker] = { companyName: item.companyName, sector: item.sector };
      return acc;
    },
    {} as Record<string, { companyName: string; sector: string }>,
  );

export const SAMPLE_AS_OF_SESSION = '2026-12-03';
export const SAMPLE_RETRIEVED_AT = '2026-12-04T15:30:00Z';

function buildTradingDates(endIso: string, count: number): string[] {
  const parts = endIso.split('-').map(Number);
  const current = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const dates: string[] = [];
  while (dates.length < count) {
    const day = current.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(current.toISOString().slice(0, 10));
    }
    current.setUTCDate(current.getUTCDate() - 1);
  }
  return dates.reverse();
}

function deterministicNoise(seed: number, step: number): number {
  const x = Math.sin(seed * 91.7 + step * 12.9898) * 43758.5453;
  const frac = x - Math.floor(x);
  return (frac - 0.5) * 2;
}

export function generateSampleBars(ticker: string, sessions = 90): StockBar[] {
  const upper = ticker.trim().toUpperCase();
  const found = WATCHLIST_SEEDS.find((s) => s.ticker === upper);
  const hashSeed = found
    ? found.seed
    : upper.split('').reduce((sum, ch, idx) => sum + ch.charCodeAt(0) * (idx + 3), 17);
  const basePrice = found ? found.basePrice : 80 + (hashSeed % 220);
  const drift = found ? found.drift : 0.0004;
  const volatility = found ? found.volatility : 0.015;

  const dates = buildTradingDates(SAMPLE_AS_OF_SESSION, sessions);
  const bars: StockBar[] = [];
  let price = basePrice * (1 - drift * sessions * 0.5);

  for (let i = 0; i < dates.length; i += 1) {
    const wave = Math.sin((i + hashSeed) / 7) * volatility * 0.55;
    const shock = deterministicNoise(hashSeed, i) * volatility;
    const ret = drift + wave + shock;
    const open = price;
    const close = Math.max(5, Number((open * (1 + ret)).toFixed(2)));
    const spread = Math.max(0.25, Math.abs(close - open) + open * volatility * 0.45);
    const high = Number((Math.max(open, close) + spread * 0.5).toFixed(2));
    const low = Number(Math.max(1, Math.min(open, close) - spread * 0.5).toFixed(2));
    const volume = Math.round(18_000_000 + Math.abs(deterministicNoise(hashSeed + 5, i)) * 28_000_000);
    bars.push({
      session: dates[i],
      open: Number(open.toFixed(2)),
      high,
      low,
      close,
      volume,
    });
    price = close;
  }
  return bars;
}

export const SAMPLE_BARS_MAP: Record<string, StockBar[]> = WATCHLIST_SEEDS.reduce(
  (acc, item) => {
    acc[item.ticker] = generateSampleBars(item.ticker, 90);
    return acc;
  },
  {} as Record<string, StockBar[]>,
);

export function getSampleStockSummary(ticker: string): StockSummary | null {
  const upper = ticker.trim().toUpperCase();
  const seed = WATCHLIST_SEEDS.find((item) => item.ticker === upper);
  if (!seed) return null;
  const bars = SAMPLE_BARS_MAP[upper];
  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2] ?? last;
  const changePct = prev.close > 0 ? ((last.close - prev.close) / prev.close) * 100 : 0;

  return {
    ticker: seed.ticker,
    companyName: seed.companyName,
    sector: seed.sector,
    currency: 'USD',
    source: 'sample (yfinance schema)',
    as_of_session: last.session,
    last_completed_close: last.close,
    previous_close: prev.close,
    change_pct: Number(changePct.toFixed(2)),
    retrieved_at: SAMPLE_RETRIEVED_AT,
    data_status: 'sample',
    isStale: false,
  };
}

export function getSampleWatchlist(): StockSummary[] {
  return WATCHLIST_SEEDS.map((item) => getSampleStockSummary(item.ticker)!);
}

const SAMPLE_HEADLINES: Record<string, NewsHeadline[]> = {
  AAPL: [
    {
      id: 'hl-aapl-1',
      title: 'Services segment margin expansion supports quarterly cash flow outlook',
      source: 'Reuters',
      published_at: '2026-12-03 16:40 UTC',
      sentiment: 'Bullish',
    },
    {
      id: 'hl-aapl-2',
      title: 'Supply-chain lead times stabilize across flagship hardware lines',
      source: 'Bloomberg',
      published_at: '2026-12-03 13:15 UTC',
      sentiment: 'Neutral',
    },
  ],
  MSFT: [
    {
      id: 'hl-msft-1',
      title: 'Enterprise cloud utilization remains steady despite measured capex guidance',
      source: 'Financial Times',
      published_at: '2026-12-03 15:20 UTC',
      sentiment: 'Bullish',
    },
    {
      id: 'hl-msft-2',
      title: 'Analysts review software seat renewal pace heading into year-end',
      source: 'MarketWatch',
      published_at: '2026-12-02 20:05 UTC',
      sentiment: 'Neutral',
    },
  ],
  NVDA: [
    {
      id: 'hl-nvda-1',
      title: 'Semiconductor index consolidates after elevated quarterly volatility',
      source: 'Reuters',
      published_at: '2026-12-03 17:10 UTC',
      sentiment: 'Bearish',
    },
    {
      id: 'hl-nvda-2',
      title: 'Data center backlog commentary keeps medium-term demand balanced',
      source: 'WSJ',
      published_at: '2026-12-03 11:45 UTC',
      sentiment: 'Neutral',
    },
  ],
  JPM: [
    {
      id: 'hl-jpm-1',
      title: 'Net interest income guidance holds steady amid flat yield curve',
      source: 'Bloomberg',
      published_at: '2026-12-03 14:30 UTC',
      sentiment: 'Bullish',
    },
  ],
  AMZN: [
    {
      id: 'hl-amzn-1',
      title: 'Retail fulfillment cost efficiencies offset softer discretionary mix',
      source: 'Reuters',
      published_at: '2026-12-03 18:05 UTC',
      sentiment: 'Neutral',
    },
  ],
};

export function buildStockAnalysisFromBars(
  ticker: string,
  bars: StockBar[],
  source: string,
  dataStatus: 'provider' | 'cached' | 'sample',
  retrievedAt: string,
): StockAnalysis {
  const upper = ticker.trim().toUpperCase();
  const seed = WATCHLIST_SEEDS.find((item) => item.ticker === upper);
  const companyName = seed?.companyName ?? `${upper} Common Equity`;
  const closes = bars.map((b) => b.close);
  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2] ?? last;
  const changePct = prev.close > 0 ? ((last.close - prev.close) / prev.close) * 100 : 0;

  const smaSeries = computeSMA(closes, 20);
  const emaSeries = computeEMA(closes, 12);
  const rsiSeries = computeRSI(closes, 14);
  const macdObj = computeMACD(closes);

  const sma20 = smaSeries[smaSeries.length - 1] ?? null;
  const ema12 = emaSeries[emaSeries.length - 1] ?? null;
  const rsi14 = rsiSeries[rsiSeries.length - 1] ?? null;
  const macdVal = macdObj.macd[macdObj.macd.length - 1] ?? null;
  const macdSignal = macdObj.signal[macdObj.signal.length - 1] ?? null;

  // Deterministic uncalibrated model score combining technical features
  let rawScore = seed ? seed.probUp : 0.52;
  if (sma20 !== null && last.close > sma20) rawScore += 0.03;
  if (sma20 !== null && last.close < sma20) rawScore -= 0.03;
  if (rsi14 !== null && rsi14 > 70) rawScore -= 0.04;
  if (rsi14 !== null && rsi14 < 35) rawScore += 0.04;
  const probabilityUp = Number(Math.max(0.28, Math.min(0.74, rawScore)).toFixed(2));
  const direction: 'UP' | 'DOWN' = probabilityUp >= 0.5 ? 'UP' : 'DOWN';

  const shapDrivers: ShapDriver[] = [
    {
      feature: 'ema12_vs_sma20',
      label: 'EMA(12) vs SMA(20) Spread',
      contribution: Number(((ema12 ?? last.close) >= (sma20 ?? last.close) ? 0.064 : -0.052).toFixed(3)),
    },
    {
      feature: 'ret_5d_momentum',
      label: '5-Session Return Momentum',
      contribution: Number((changePct >= 0 ? 0.041 : -0.047).toFixed(3)),
    },
    {
      feature: 'rsi_14_regime',
      label: 'RSI(14) Mean-Reversion',
      contribution: Number(((rsi14 ?? 50) > 62 ? -0.036 : 0.029).toFixed(3)),
    },
    {
      feature: 'vol_20d_realized',
      label: '20-Session Realized Volatility',
      contribution: Number(((seed?.volatility ?? 0.015) > 0.018 ? -0.048 : 0.018).toFixed(3)),
    },
    {
      feature: 'macd_hist_slope',
      label: 'MACD Histogram Slope',
      contribution: Number(((macdVal ?? 0) >= (macdSignal ?? 0) ? 0.026 : -0.024).toFixed(3)),
    },
  ];

  const headlines = SAMPLE_HEADLINES[upper] ?? [];
  const hasNews = headlines.length > 0;
  let sentimentLabel: 'Bullish' | 'Neutral' | 'Bearish' = 'Neutral';
  let sentimentScore = 0.04;
  if (hasNews) {
    const bullishCount = headlines.filter((h) => h.sentiment === 'Bullish').length;
    const bearishCount = headlines.filter((h) => h.sentiment === 'Bearish').length;
    if (bullishCount > bearishCount) {
      sentimentLabel = 'Bullish';
      sentimentScore = 0.34;
    } else if (bearishCount > bullishCount) {
      sentimentLabel = 'Bearish';
      sentimentScore = -0.28;
    }
  }

  return {
    ticker: upper,
    companyName,
    as_of_session: last.session,
    target_session: nextTradingSession(last.session),
    source,
    data_status: dataStatus,
    last_completed_close: last.close,
    previous_close: prev.close,
    change_pct: Number(changePct.toFixed(2)),
    currency: 'USD',
    retrieved_at: retrievedAt,
    isStale: false,
    prediction: {
      direction,
      probability_up: probabilityUp,
      calibrated: false,
      model_version: 'v0.1',
      model_score_label: 'Uncalibrated model score',
    },
    technical: {
      sma_20: sma20,
      ema_12: ema12,
      rsi_14: rsi14,
      macd: macdVal,
      macd_signal: macdSignal,
    },
    shap: {
      available: true,
      model_version: 'v0.1',
      drivers: shapDrivers,
    },
    sentiment: hasNews
      ? {
          available: true,
          label: sentimentLabel,
          score: sentimentScore,
          model: 'FinBERT (session headlines)',
          headlines,
        }
      : {
          available: false,
          headlines: [],
        },
  };
}

export const INITIAL_DEMO_HOLDINGS: HoldingItem[] = [
  { id: 'hold-aapl', ticker: 'AAPL', quantity: 14, average_cost: 205.5 },
  { id: 'hold-msft', ticker: 'MSFT', quantity: 5, average_cost: 398.0 },
  { id: 'hold-jnj', ticker: 'JNJ', quantity: 8, average_cost: 154.25 },
];

export const INITIAL_DEMO_PREDICTIONS: SavedPrediction[] = [
  {
    id: 'pred-101',
    ticker: 'AAPL',
    as_of_session: '2026-12-03',
    target_session: '2026-12-04',
    direction: 'UP',
    probability_up: 0.61,
    calibrated: false,
    model_version: 'v0.1',
    as_of_close: SAMPLE_BARS_MAP.AAPL[SAMPLE_BARS_MAP.AAPL.length - 1].close,
    realized_close: null,
    realized_direction: null,
    outcome_status: 'pending',
    saved_at: '2026-12-03T21:15:00Z',
  },
  {
    id: 'pred-102',
    ticker: 'MSFT',
    as_of_session: '2026-11-27',
    target_session: '2026-11-30',
    direction: 'UP',
    probability_up: 0.59,
    calibrated: false,
    model_version: 'v0.1',
    as_of_close: 424.1,
    realized_close: 427.85,
    realized_direction: 'UP',
    outcome_status: 'correct',
    saved_at: '2026-11-27T22:00:00Z',
  },
  {
    id: 'pred-103',
    ticker: 'NVDA',
    as_of_session: '2026-11-25',
    target_session: '2026-11-26',
    direction: 'DOWN',
    probability_up: 0.43,
    calibrated: false,
    model_version: 'v0.1',
    as_of_close: 138.4,
    realized_close: 136.9,
    realized_direction: 'DOWN',
    outcome_status: 'correct',
    saved_at: '2026-11-25T21:40:00Z',
  },
  {
    id: 'pred-104',
    ticker: 'JPM',
    as_of_session: '2026-11-20',
    target_session: '2026-11-23',
    direction: 'UP',
    probability_up: 0.56,
    calibrated: false,
    model_version: 'v0.1',
    as_of_close: 230.4,
    realized_close: 228.95,
    realized_direction: 'DOWN',
    outcome_status: 'incorrect',
    saved_at: '2026-11-20T21:10:00Z',
  },
  {
    id: 'pred-105',
    ticker: 'AAPL',
    as_of_session: '2026-11-18',
    target_session: '2026-11-19',
    direction: 'UP',
    probability_up: 0.63,
    calibrated: false,
    model_version: 'v0.1',
    as_of_close: 221.3,
    realized_close: 223.05,
    realized_direction: 'UP',
    outcome_status: 'correct',
    saved_at: '2026-11-18T21:05:00Z',
  },
];

export const MODEL_VERSION_HISTORY: ModelVersionRecord[] = [
  {
    id: 'mv-2',
    version: 'v0.2-rc1',
    name: 'XGBoost + FinBERT Candidate',
    status: 'candidate',
    promoted_at: '2026-12-01',
    feature_schema: 'tech-v1 + finbert-v1',
    notes: 'Awaiting walk-forward probability calibration before promotion.',
  },
  {
    id: 'mv-1',
    version: 'v0.1',
    name: 'XGBoost Technical Baseline',
    status: 'active',
    promoted_at: '2026-11-01',
    feature_schema: 'tech-v1 (OHLCV, SMA, EMA, RSI, MACD)',
    notes: 'Active uncalibrated directional classifier on completed daily sessions.',
  },
  {
    id: 'mv-0',
    version: 'v0.0-seed',
    name: 'Logistic Regression Benchmark',
    status: 'archived',
    promoted_at: '2026-10-19',
    feature_schema: 'tech-v0 (returns + 20d vol)',
    notes: 'Initial P0 reference benchmark archived after baseline validation.',
  },
];

export const SIMILAR_HISTORICAL_CASES: SimilarHistoricalCase[] = [
  {
    id: 'sim-1',
    ticker: 'AAPL',
    matched_session: '2025-09-18',
    similarity_score: 0.94,
    regime_summary: 'RSI 56.4 · Mild uptrend above SMA(20) · Low realized vol',
    realized_next_return_pct: 0.84,
    realized_direction: 'UP',
  },
  {
    id: 'sim-2',
    ticker: 'MSFT',
    matched_session: '2025-05-14',
    similarity_score: 0.91,
    regime_summary: 'Positive MACD crossover · Tight 10-session trading range',
    realized_next_return_pct: 0.52,
    realized_direction: 'UP',
  },
  {
    id: 'sim-3',
    ticker: 'NVDA',
    matched_session: '2025-03-06',
    similarity_score: 0.88,
    regime_summary: 'Elevated 20d volatility · Pullback toward EMA(12) support',
    realized_next_return_pct: -1.16,
    realized_direction: 'DOWN',
  },
];
