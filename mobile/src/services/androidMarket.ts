import { requireOptionalNativeModule } from 'expo-modules-core';
import type {
  HistoryPeriod,
  StockHistory,
  StockAnalysis,
  StockBar,
  NewsHeadline,
  SentimentSummary,
  SentimentLabel,
} from '../types/finpilot';
import { predictOnDevice, type DirectionModel } from '../utils/direction';
import model from '../data/androidModel.json';
import holidays from '../data/marketHolidays.json';

const native = requireOptionalNativeModule<{ score(titles: string[]): Promise<number[][]> }>(
  'FinPilotModel',
);
const closed = new Set(holidays);
function nextSession(session: string) {
  const d = new Date(session + 'T12:00:00Z');
  do {
    d.setUTCDate(d.getUTCDate() + 1);
  } while (d.getUTCDay() % 6 === 0 || closed.has(d.toISOString().slice(0, 10)));
  return d.toISOString().slice(0, 10);
}

async function query(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': 'FinPilot/0.1 (Android)' },
      signal: controller.signal,
      credentials: 'omit',
    });
    if (!r.ok) throw Error('Market data is unavailable. Please try again later.');
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

type Prices = StockHistory & { companyName: string };
async function prices(ticker: string, period: HistoryPeriod): Promise<Prices> {
  const data = await query(
    'https://query1.finance.yahoo.com/v8/finance/chart/' +
      encodeURIComponent(ticker) +
      '?range=' +
      period +
      '&interval=1d',
  );
  const chart = data.chart?.result?.[0];
  if (
    chart?.meta?.symbol !== ticker ||
    chart.meta.currency !== 'USD' ||
    chart.meta.exchangeTimezoneName !== 'America/New_York'
  )
    throw Error('Choose a US stock priced in dollars.');
  const quote = chart.indicators.quote[0],
    adjusted = chart.indicators.adjclose?.[0]?.adjclose;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date());
  const now = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const today = [now.year, now.month, now.day].join('-');
  const bars: StockBar[] = [];
  chart.timestamp.forEach((seconds: number, i: number) => {
    const session = new Date(seconds * 1000).toISOString().slice(0, 10);
    if (session > today || (session === today && now.hour + now.minute < '1615')) return;
    const close = adjusted?.[i],
      ratio = close / quote.close[i];
    const volume = quote.volume[i];
    if (
      ![quote.open[i], quote.high[i], quote.low[i], quote.close[i], close].every(
        (v) => Number.isFinite(v) && v > 0,
      ) ||
      !Number.isFinite(volume) ||
      volume < 0
    )
      return;
    bars.push({
      session,
      open: quote.open[i] * ratio,
      high: quote.high[i] * ratio,
      low: quote.low[i] * ratio,
      close,
      volume,
    });
  });
  if (bars.length < 2) throw Error('No completed trading history available.');
  return {
    ticker,
    companyName: chart.meta.longName || chart.meta.shortName || ticker,
    currency: 'USD',
    source: 'Yahoo Finance',
    period,
    retrieved_at: new Date().toISOString(),
    bars,
    data_status: 'provider',
  };
}
const cache = new Map<string, { until: number; result: Promise<Prices> }>();
export function history(ticker: string, period: HistoryPeriod) {
  const key = ticker + '_' + period;
  const item = cache.get(key);
  if (item && item.until > Date.now()) return item.result;
  if (cache.size >= 50) cache.delete(cache.keys().next().value!);
  const result = prices(ticker, period).catch((e) => {
    cache.delete(key);
    throw e;
  });
  cache.set(key, { until: Date.now() + 120000, result });
  return result;
}
export function summarize(p: Prices) {
  const { bars, ticker, currency, source, companyName, retrieved_at, data_status } = p;
  const { session, close } = bars[bars.length - 1],
    previous = bars[bars.length - 2].close;
  return {
    ticker,
    currency,
    source,
    companyName,
    retrieved_at,
    data_status,
    as_of_session: session,
    last_completed_close: close,
    previous_close: previous,
    change_pct: 100 * (close / previous - 1),
  };
}
function tone(positive: number, negative: number, neutral: number): SentimentLabel {
  if (positive > Math.max(negative, neutral)) return 'Bullish';
  if (negative > Math.max(positive, neutral)) return 'Bearish';
  return 'Neutral';
}
type Story = {
  title: string;
  publisher: string;
  relatedTickers?: string[];
  providerPublishTime: number;
  type: string;
  uuid: string;
  link: string;
};
async function sentiment(
  ticker: string,
  company: string,
  session: string,
): Promise<SentimentSummary> {
  const unavailable: SentimentSummary = {
    available: false,
    status: 'unavailable',
    reason: 'source_unavailable',
    label: null,
    score: null,
    headline_count: 0,
    model: null,
    model_revision: null,
    as_of_session: session,
    retrieved_at: new Date().toISOString(),
    headlines: [],
  };
  try {
    const data = await query(
      'https://query2.finance.yahoo.com/v1/finance/search?q=' +
        encodeURIComponent(ticker) +
        '&quotesCount=3&newsCount=40&enableFuzzyQuery=false&newsQueryId=news_cie_vespa',
    );
    const seen = new Set<string>();
    const brand = company.split(' ')[0].toUpperCase();
    const stories: Story[] = data.news
      .filter((n: Story) => {
        const age = Date.now() / 1000 - n.providerPublishTime;
        if (
          n.type !== 'STORY' ||
          !n.relatedTickers?.includes(ticker) ||
          !(age >= 0 && age <= 604800) ||
          !n.title?.trim()
        )
          return false;
        const title = n.title.trim().toUpperCase();
        const words = title.split(/[^A-Z0-9]+/);
        if (
          n.relatedTickers.length > 1 &&
          !(ticker.length > 2 && words.includes(ticker)) &&
          !(brand.length >= 3 && words.includes(brand))
        )
          return false;
        if (seen.has(title)) return false;
        seen.add(title);
        return true;
      })
      .sort((a: Story, b: Story) => b.providerPublishTime - a.providerPublishTime)
      .slice(0, 20);
    if (!stories.length) return { ...unavailable, reason: 'no_valid_headlines' };
    unavailable.reason = 'model_unavailable';
    if (!native) return unavailable;
    const scores = await native.score(stories.map((n) => n.title));
    if (scores.length !== stories.length) return unavailable;
    const headlines: NewsHeadline[] = stories.map((n, i) => {
      const [positive, negative, neutral] = scores[i];
      if (
        Math.abs(positive + negative + neutral - 1) > 0.001 ||
        ![positive, negative, neutral].every((x) => Number.isFinite(x) && x >= 0 && x <= 1)
      )
        throw Error('Invalid scores');
      const label = tone(positive, negative, neutral);
      return {
        ticker,
        provider_id: n.uuid || null,
        title: n.title,
        source: n.publisher || 'Yahoo Finance',
        url: n.link?.startsWith('https://') ? n.link : null,
        published_at: new Date(n.providerPublishTime * 1000).toISOString(),
        label,
        probabilities: { positive, negative, neutral },
      };
    });
    const mean = (i: number) => scores.reduce((total, row) => total + row[i], 0) / scores.length;
    const score = Number((mean(0) - mean(1)).toFixed(4));
    return {
      ...unavailable,
      available: true,
      status: 'available',
      reason: null,
      score,
      label: tone(mean(0), mean(1), mean(2)),
      headline_count: headlines.length,
      model: 'ProsusAI/finbert',
      model_revision: '0bc2ac10dda6929bcb1f77ccc43c7ec5c424f031',
      headlines,
    };
  } catch {
    return unavailable;
  }
}
export async function analyze(ticker: string): Promise<StockAnalysis> {
  const prices = await history(ticker, '1y');
  const summary = summarize(prices);
  const bars = prices.bars;
  const target_session = nextSession(summary.as_of_session);
  if (Date.now() - Date.parse(target_session) > 86400000) {
    cache.delete(ticker + '_1y');
    throw Error('Prices are out of date. Please try again later.');
  }
  const { technical, probability_up, features } = predictOnDevice(
    bars,
    model as unknown as DirectionModel,
  );
  const historical_loss_fractions: number[] = [];
  let start = 0;
  for (let i = 1; i < bars.length; i++) {
    if (nextSession(bars[i - 1].session) !== bars[i].session) start = i;
    if (i - start >= 20)
      historical_loss_fractions.push(
        Math.max(
          0,
          1 - Math.min(...bars.slice(i - 19, i + 1).map((b) => b.close)) / bars[i - 20].close,
        ),
      );
  }
  return {
    ...summary,
    target_session,
    technical,
    historical_loss_fractions,
    features,
    prediction: {
      probability_up,
      direction: probability_up >= 0.5 ? 'UP' : 'DOWN',
      calibrated: false,
      model_version: model.version,
      model_name: 'XGBoost',
      model_score_label: 'Model score',
    },
    shap: { available: false, drivers: [], model_version: model.version },
    sentiment: await sentiment(ticker, summary.companyName, summary.as_of_session),
  };
}
