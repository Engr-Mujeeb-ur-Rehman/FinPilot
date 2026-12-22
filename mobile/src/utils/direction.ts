import type { StockBar } from '../types/finpilot';

type Tree = number | [number, number, Tree, Tree];
export type DirectionModel = { version: string; columns: string[]; bias: number; trees: Tree[] };
const average = (a: number[]) => a.reduce((n, v) => n + v, 0) / a.length;
function deviation(a: number[]) {
  const m = average(a);
  return Math.sqrt(a.reduce((n, v) => n + (v - m) ** 2, 0) / (a.length - 1));
}
const last = (a: number[]) => a[a.length - 1];
function ema(a: number[], alpha: number) {
  const result = [a[0]];
  for (let i = 1; i < a.length; i++) result.push(last(result) * (1 - alpha) + alpha * a[i]);
  return result;
}

export function predictOnDevice(bars: StockBar[], model: DirectionModel) {
  if (bars.length < 50) throw new Error('Insufficient completed history');
  const close = bars.map((b) => b.close),
    vol = bars.map((b) => b.volume),
    price = last(close);
  const change = close.slice(1).map((v, i) => v - close[i]);
  const gain = last(
    ema(
      change.map((d) => Math.max(d, 0)),
      1 / 14,
    ),
  );
  const loss = last(
    ema(
      change.map((d) => Math.max(-d, 0)),
      1 / 14,
    ),
  );
  const rsi = loss ? 100 - 100 / (1 + gain / loss) : gain ? 100 : 50;
  const fast = ema(close, 2 / 13),
    slow = ema(close, 2 / 27);
  const macd = fast.slice(25).map((x, i) => x - slow[i + 25]);
  const signal = last(ema(macd, 2 / 10));
  const sma = (n: number) => average(close.slice(-n));
  const band = 4 * deviation(close.slice(-20));
  const returns = change.map((d, i) => d / close[i]);
  const prevVol = vol[vol.length - 2],
    avgVol = average(vol.slice(-20));
  const volatility = deviation(returns.slice(-20));
  const features = [
    last(returns),
    price / close[close.length - 6] - 1,
    price / close[close.length - 11] - 1,
    ...[10, 20, 50].map((n) => price / sma(n) - 1),
    last(macd) / price,
    (rsi - 50) / 50,
    last(macd) / price,
    (last(macd) - signal) / price,
    volatility,
    band / sma(20),
    band ? Math.min(1, Math.max(0, (price - sma(20)) / band + 0.5)) : 0.5,
    prevVol ? Math.max(-0.95, Math.min(5, last(vol) / prevVol - 1)) : 0,
    avgVol ? Math.min(6, last(vol) / avgVol) : 1,
  ].map((x) => Math.fround(Number(x.toFixed(6))));
  if (features.length !== model.columns.length || features.some((v) => !Number.isFinite(v)))
    throw new Error('Invalid model input');
  let margin = model.bias;
  for (const root of model.trees) {
    let node = root;
    while (typeof node !== 'number')
      node = features[node[0]] < Math.fround(node[1]) ? node[2] : node[3];
    margin += node;
  }
  const probability_up = 1 / (1 + Math.exp(-margin));
  return {
    probability_up,
    features,
    technical: {
      sma_20: sma(20),
      sma_50: sma(50),
      ema_12: last(fast),
      rsi_14: rsi,
      macd: last(macd),
      macd_signal: signal,
      volatility_20d: volatility,
    },
  };
}
