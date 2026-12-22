import Constants from 'expo-constants';
import { Platform } from 'react-native';
import * as device from './androidMarket';
import { computePortfolioRisk, optimizePortfolioLongOnly } from '../utils/finance';
export const standalone = !__DEV__ && Platform.OS === 'android';

import {
  AdminStats,
  LoginEvent,
  AdminUserSummary,
  AuthResponse,
  AuthUser,
  BackendModelsStatus,
  DataSourceStatus,
  HealthResponse,
  HistoryPeriod,
  PortfolioOptimizationResult,
  PortfolioRiskMetrics,
  PreferencesResponse,
  RiskTolerance,
  SavedPrediction,
  SimilarHistoricalCase,
  StockAnalysis,
  StockBar,
  StockHistory,
  StockSummary,
  SentimentSummary,
  UserRole,
} from '../types/finpilot';
import { COMPANY_LOOKUP } from '../data/sampleData';
import { isSessionStale } from '../utils/finance';

export const DEFAULT_LAN_API_BASE_URL = 'http://192.168.1.3:8000/api/v1';
export const DEFAULT_WEB_API_BASE_URL = 'http://127.0.0.1:8000/api/v1';

function detectExpoLanHost(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (
      Constants as unknown as {
        manifest2?: { extra?: { expoClient?: { hostUri?: string } } };
      }
    ).manifest2?.extra?.expoClient?.hostUri;

  if (!hostUri) return null;
  const host = hostUri.split(':')[0]?.trim();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.exp.direct')) {
    return null;
  }
  return host;
}

export function getDefaultApiBaseUrl(): string {
  if (standalone) return 'https://finpilot-p4.finpilot-mujeeb.workers.dev/api/v1';
  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return normalizeBaseUrl(envUrl);
  }

  if (Platform.OS === 'web') {
    if (
      typeof window !== 'undefined' &&
      window.location?.hostname &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      return `http://${window.location.hostname}:8000/api/v1`;
    }
    return DEFAULT_WEB_API_BASE_URL;
  }

  const detectedHost = detectExpoLanHost();
  return detectedHost ? `http://${detectedHost}:8000/api/v1` : DEFAULT_LAN_API_BASE_URL;
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  // Auto-append /api/v1 if the user entered only scheme://host[:port]
  if (/^https?:\/\/[^/]+$/i.test(trimmed)) {
    return `${trimmed}/api/v1`;
  }
  return trimmed;
}

export class ApiRequestError extends Error {
  status?: number;
  code?: string;
  isOffline: boolean;

  constructor(message: string, options?: { status?: number; code?: string; isOffline?: boolean }) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = options?.status;
    this.code = options?.code;
    this.isOffline = Boolean(options?.isOffline);
  }
}

// --- Auth token plumbing -----------------------------------------------------
// The AuthContext owns the token; every request made through fetchJson
// automatically carries it, so existing callers need no changes.
let authSession: { token: string; baseUrl: string } | null = null;
let unauthorizedHandler: ((code?: string) => void) | null = null;

export function setAuthToken(token: string | null, baseUrl: string): void {
  authSession = token ? { token, baseUrl: normalizeBaseUrl(baseUrl) } : null;
}

export function setUnauthorizedHandler(handler: ((code?: string) => void) | null): void {
  unauthorizedHandler = handler;
}

async function fetchJson<T>(
  baseUrl: string,
  path: string,
  init?: RequestInit,
  timeoutMs = 5500,
): Promise<T> {
  if (
    !__DEV__ &&
    Platform.OS !== 'web' &&
    (!baseUrl.startsWith('https://') || normalizeBaseUrl(baseUrl) !== getDefaultApiBaseUrl())
  ) {
    throw new ApiRequestError('This release needs a secure FinPilot server.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const normalizedBase = normalizeBaseUrl(baseUrl);
  const url = `${normalizedBase}${path}`;
  const session = authSession?.baseUrl === normalizedBase ? authSession : null;

  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      let detailMessage = `Request failed (${response.status})`;
      let code: string | undefined;
      try {
        const body = await response.json();
        const detail = body?.detail ?? body?.error;
        if (typeof detail === 'string') {
          detailMessage = detail;
        } else if (Array.isArray(detail) && detail.length > 0) {
          // FastAPI/Pydantic validation errors.
          detailMessage = String(detail[0]?.msg ?? detailMessage);
          code = 'VALIDATION_ERROR';
        } else if (detail && typeof detail === 'object') {
          detailMessage = detail.message || detailMessage;
          code = detail.code;
        }
      } catch {
        // Ignore JSON parse errors on non-JSON failure responses.
      }
      if (response.status === 401 && session && session === authSession) {
        unauthorizedHandler?.(code);
      }
      throw new ApiRequestError(detailMessage, {
        status: response.status,
        code,
        isOffline: response.status >= 503,
      });
    }

    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiRequestError) throw err;
    throw new ApiRequestError('Backend unreachable on configured LAN address.', {
      isOffline: true,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBackendHealth(baseUrl: string): Promise<HealthResponse> {
  return fetchJson<HealthResponse>(baseUrl, '/health', { method: 'GET' }, 4000);
}

export async function fetchStockSummary(baseUrl: string, ticker: string): Promise<StockSummary> {
  if (standalone) return device.summarize(await device.history(ticker.trim().toUpperCase(), '1mo'));
  const symbol = ticker.trim().toUpperCase();
  const [summary, history] = await Promise.all([
    fetchJson<{
      ticker: string;
      currency: string;
      source: string;
      as_of_session: string;
      last_completed_close: number;
      retrieved_at: string;
      data_status: 'provider' | 'cached' | 'sample';
    }>(baseUrl, `/stocks/${encodeURIComponent(symbol)}`),
    fetchJson<{
      bars: StockBar[];
    }>(baseUrl, `/stocks/${encodeURIComponent(symbol)}/history?period=1mo`).catch(() => ({
      bars: [],
    })),
  ]);

  const bars = history.bars ?? [];
  const prevClose = bars.length >= 2 ? bars[bars.length - 2].close : summary.last_completed_close;
  const changePct =
    prevClose > 0 ? ((summary.last_completed_close - prevClose) / prevClose) * 100 : 0;
  const meta = COMPANY_LOOKUP[symbol];

  return {
    ticker: summary.ticker,
    companyName: meta?.companyName ?? `${summary.ticker} Equity`,
    sector: meta?.sector,
    currency: summary.currency,
    source: summary.source,
    as_of_session: summary.as_of_session,
    last_completed_close: summary.last_completed_close,
    previous_close: prevClose,
    change_pct: Number(changePct.toFixed(2)),
    retrieved_at: summary.retrieved_at,
    data_status: summary.data_status,
    isStale: isSessionStale(summary.as_of_session),
  };
}

export async function fetchStockHistory(
  baseUrl: string,
  ticker: string,
  period: HistoryPeriod = '3mo',
): Promise<StockHistory> {
  if (standalone) return device.history(ticker.trim().toUpperCase(), period);
  const symbol = ticker.trim().toUpperCase();
  return fetchJson<StockHistory>(
    baseUrl,
    `/stocks/${encodeURIComponent(symbol)}/history?period=${encodeURIComponent(period)}`,
  );
}

export async function fetchPreferences(baseUrl: string): Promise<PreferencesResponse> {
  return fetchJson<PreferencesResponse>(baseUrl, '/preferences');
}

export async function savePreferences(
  baseUrl: string,
  riskLevel: RiskTolerance,
  investmentHorizon: string | null = 'long-term',
): Promise<PreferencesResponse> {
  return fetchJson<PreferencesResponse>(baseUrl, '/preferences', {
    method: 'PUT',
    body: JSON.stringify({
      risk_level: riskLevel,
      investment_horizon: investmentHorizon,
    }),
  });
}

export interface RemotePortfolio {
  id: number;
  name: string;
  created_at?: string;
  holdings: {
    id?: number;
    portfolio_id?: number;
    ticker: string;
    quantity: number;
    average_cost: number;
  }[];
}

export async function fetchPortfolios(baseUrl: string): Promise<RemotePortfolio[]> {
  return fetchJson<RemotePortfolio[]>(baseUrl, '/portfolios');
}

export async function createRemotePortfolio(
  baseUrl: string,
  name: string,
): Promise<RemotePortfolio> {
  return fetchJson<RemotePortfolio>(baseUrl, '/portfolios', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export async function resetRemoteDemoPortfolio(baseUrl: string): Promise<RemotePortfolio> {
  return fetchJson<RemotePortfolio>(baseUrl, '/portfolios/reset-demo', { method: 'POST' }, 10000);
}

export async function addRemoteHolding(
  baseUrl: string,
  portfolioId: number,
  input: { ticker: string; quantity: number; average_cost: number },
): Promise<{ id: number; ticker: string; quantity: number; average_cost: number }> {
  return fetchJson(baseUrl, `/portfolios/${portfolioId}/holdings`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateRemoteHolding(
  baseUrl: string,
  portfolioId: number,
  holdingId: number,
  input: { quantity?: number; average_cost?: number },
): Promise<{ id: number; ticker: string; quantity: number; average_cost: number }> {
  return fetchJson(baseUrl, `/portfolios/${portfolioId}/holdings/${holdingId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteRemoteHolding(
  baseUrl: string,
  portfolioId: number,
  holdingId: number,
): Promise<void> {
  await fetchJson<void>(baseUrl, `/portfolios/${portfolioId}/holdings/${holdingId}`, {
    method: 'DELETE',
  });
}

async function portfolioPrices(baseUrl: string, id: number, lookback = 252) {
  const portfolio = (await fetchPortfolios(baseUrl)).find((p) => p.id === id);
  if (!portfolio) throw Error('Portfolio unavailable');
  const holdings = portfolio.holdings.map((h) => ({ ...h, id: String(h.id) }));
  const series = await Promise.all(holdings.map((h) => device.history(h.ticker, '1y')));
  const common = series
    .reduce(
      (days, s) => {
        const sessions = new Set(s.bars.map((b) => b.session));
        return days.filter((d) => sessions.has(d));
      },
      series[0]?.bars.map((b) => b.session) ?? [],
    )
    .slice(-lookback - 1);
  if (common.length < 2) throw Error('Not enough shared trading days.');
  const included = new Set(common);
  const bars = Object.fromEntries(
    series.map((s) => [s.ticker, s.bars.filter((b) => included.has(b.session))]),
  );
  return { holdings, bars, date: common[common.length - 1] };
}

export async function analyzeRemotePortfolio(
  baseUrl: string,
  portfolioId: number,
  lookbackSessions = 252,
): Promise<PortfolioRiskMetrics> {
  if (standalone) {
    const p = await portfolioPrices(baseUrl, portfolioId, lookbackSessions);
    return computePortfolioRisk(p.holdings, p.bars, p.date, 'provider');
  }
  const res = await fetchJson<{
    portfolio_id: number;
    data_status: DataSourceStatus;
    as_of_session: string;
    lookback_sessions: number;
    annualization_factor: number;
    total_value: number;
    annualized_volatility_estimate: number;
    expected_annual_return_estimate: number;
    max_weight: number;
    concentration_level: 'low' | 'moderate' | 'high';
    concentration_label: string;
    diversification_score: number;
    holdings: {
      id: number;
      ticker: string;
      last_close: number;
      market_value: number;
      current_weight: number;
    }[];
    correlation_matrix: Record<string, Record<string, number>>;
    warnings: string[];
  }>(
    baseUrl,
    `/portfolios/${portfolioId}/analyze`,
    {
      method: 'POST',
      body: JSON.stringify({ lookback_sessions: lookbackSessions, annualization_factor: 252 }),
    },
    12000,
  );

  return {
    as_of_session: res.as_of_session,
    lookback_sessions: res.lookback_sessions,
    frequency: `Daily completed close (${res.annualization_factor}d annualized · Backend)`,
    annualized_volatility: res.annualized_volatility_estimate,
    max_single_asset_weight: res.max_weight,
    concentration_level: res.concentration_level,
    concentration_label: res.concentration_label,
    total_estimated_value: res.total_value,
    holdings_weights: res.holdings.map((h) => ({
      ticker: h.ticker,
      weight: h.current_weight,
      market_value: h.market_value,
      last_close: h.last_close,
    })),
    diversification_score: res.diversification_score,
    expected_annual_return: res.expected_annual_return_estimate,
    correlation_matrix: res.correlation_matrix,
    warnings: res.warnings,
    data_status: res.data_status,
  };
}

export async function optimizeRemotePortfolio(
  baseUrl: string,
  portfolioId: number,
  maxSingleAssetWeight?: number,
): Promise<PortfolioOptimizationResult> {
  if (standalone) {
    const p = await portfolioPrices(baseUrl, portfolioId);
    return optimizePortfolioLongOnly(
      p.holdings,
      p.bars,
      (await fetchPreferences(baseUrl)).risk_level,
      p.date,
      maxSingleAssetWeight,
    );
  }
  const res = await fetchJson<{
    portfolio_id: number;
    status: 'optimal' | 'infeasible';
    reason: string | null;
    max_single_asset_weight: number;
    as_of_session: string;
    lookback_sessions: number;
    current_weights: Record<string, number>;
    suggested_weights: Record<string, number> | null;
    current_annualized_volatility_estimate: number;
    suggested_annualized_volatility_estimate: number | null;
    current_max_weight: number;
    suggested_max_weight: number | null;
    current_concentration: string;
    suggested_concentration: string | null;
  }>(
    baseUrl,
    `/portfolios/${portfolioId}/optimize`,
    {
      method: 'POST',
      body: JSON.stringify({
        method: 'min_volatility',
        ...(maxSingleAssetWeight !== undefined
          ? { max_single_asset_weight: maxSingleAssetWeight }
          : {}),
        long_only: true,
        lookback_sessions: 252,
      }),
    },
    12000,
  );

  const tickers = Object.keys(res.current_weights);
  return {
    status: res.status,
    reason: res.reason ?? undefined,
    max_single_asset_weight_cap: res.max_single_asset_weight,
    current_volatility: res.current_annualized_volatility_estimate,
    suggested_volatility:
      res.suggested_annualized_volatility_estimate ?? res.current_annualized_volatility_estimate,
    current_max_weight: res.current_max_weight,
    suggested_max_weight: res.suggested_max_weight ?? res.current_max_weight,
    current_concentration: res.current_concentration,
    suggested_concentration: res.suggested_concentration ?? res.current_concentration,
    suggested_weights: tickers.map((tk) => ({
      ticker: tk,
      current_weight: res.current_weights[tk] ?? 0,
      suggested_weight: res.suggested_weights?.[tk] ?? res.current_weights[tk] ?? 0,
    })),
    lookback_sessions: res.lookback_sessions,
    as_of_session: res.as_of_session,
  };
}

// --- Stock ML Analysis & Predictions -------------------------------------------

export async function fetchStockAnalysis(baseUrl: string, ticker: string): Promise<StockAnalysis> {
  if (standalone) return device.analyze(ticker.trim().toUpperCase());
  const symbol = ticker.trim().toUpperCase();
  const raw = await fetchJson<{
    ticker: string;
    as_of_session: string;
    target_session: string;
    source: string;
    data_status: DataSourceStatus;
    last_completed_close: number;
    previous_close: number;
    change_pct: number;
    currency: string;
    prediction: {
      direction: 'UP' | 'DOWN';
      probability_up: number;
      confidence_tier: 'low' | 'moderate' | 'high';
      calibrated: boolean;
      model_version: string;
      model_name: string;
      model_score_label: string;
    };
    technical: {
      sma_20: number | null;
      sma_50: number | null;
      ema_12: number | null;
      rsi_14: number | null;
      macd: number | null;
      macd_signal: number | null;
      volatility_20d: number | null;
    };
    sentiment: SentimentSummary | null;
    historical_loss_fractions?: number[];
    explanation: null | {
      available?: boolean;
      model_version?: string;
      drivers?: StockAnalysis['shap']['drivers'];
    };
    retrieved_at: string;
  }>(baseUrl, `/stocks/${encodeURIComponent(symbol)}/analysis`, { method: 'GET' }, 45000);

  const meta = COMPANY_LOOKUP[symbol];
  return {
    ticker: raw.ticker,
    companyName: meta?.companyName ?? `${raw.ticker} Equity`,
    as_of_session: raw.as_of_session,
    target_session: raw.target_session,
    source: raw.source,
    data_status: raw.data_status,
    last_completed_close: raw.last_completed_close,
    previous_close: raw.previous_close,
    change_pct: Number(raw.change_pct.toFixed(2)),
    currency: raw.currency,
    retrieved_at: raw.retrieved_at,
    isStale: isSessionStale(raw.as_of_session),
    prediction: raw.prediction,
    technical: raw.technical,
    historical_loss_fractions: raw.historical_loss_fractions,
    shap: {
      available: Boolean(raw.explanation?.available),
      model_version: raw.explanation?.model_version ?? raw.prediction.model_version,
      drivers: raw.explanation?.drivers ?? [],
    },
    sentiment: raw.sentiment ?? {
      available: false,
      status: 'unavailable',
      reason: 'source_unavailable',
      label: null,
      score: null,
      headline_count: 0,
      model: null,
      model_revision: null,
      as_of_session: raw.as_of_session,
      retrieved_at: null,
      headlines: [],
    },
  };
}

interface RemoteSavedPrediction {
  id: number;
  ticker: string;
  as_of_session: string;
  target_session: string;
  direction: 'UP' | 'DOWN';
  probability_up: number;
  calibrated: boolean;
  model_version: string;
  as_of_close: number;
  realized_close: number | null;
  realized_direction: 'UP' | 'DOWN' | null;
  outcome_status: 'pending' | 'correct' | 'incorrect';
  saved_at: string;
  created?: boolean | null;
}

function mapSavedPrediction(r: RemoteSavedPrediction): SavedPrediction {
  return {
    id: String(r.id),
    ticker: r.ticker,
    as_of_session: r.as_of_session,
    target_session: r.target_session,
    direction: r.direction,
    probability_up: r.probability_up,
    calibrated: r.calibrated,
    model_version: r.model_version,
    as_of_close: r.as_of_close,
    realized_close: r.realized_close,
    realized_direction: r.realized_direction,
    outcome_status: r.outcome_status,
    saved_at: r.saved_at,
  };
}

export async function postSavePrediction(
  baseUrl: string,
  ticker: string,
  asOfSession?: string,
  analysis?: StockAnalysis,
): Promise<{ created: boolean; record: SavedPrediction }> {
  const res = await fetchJson<RemoteSavedPrediction>(
    baseUrl,
    '/predictions',
    {
      method: 'POST',
      body: JSON.stringify({
        ticker: ticker.trim().toUpperCase(),
        ...(asOfSession ? { as_of_session: asOfSession } : {}),
        ...(standalone && analysis
          ? {
              features: analysis.features,
              target_session: analysis.target_session,
              probability_up: analysis.prediction.probability_up,
              as_of_close: analysis.last_completed_close,
            }
          : {}),
        save: true,
      }),
    },
    12000,
  );
  return {
    created: Boolean(res.created),
    record: mapSavedPrediction(res),
  };
}

export async function fetchPredictionsHistory(
  baseUrl: string,
  limit = 30,
): Promise<SavedPrediction[]> {
  const rows = await fetchJson<RemoteSavedPrediction[]>(
    baseUrl,
    `/predictions/history?limit=${limit}`,
  );
  const records = rows.slice(0, limit).map(mapSavedPrediction);
  if (!standalone) return records;
  const owner = authSession;
  const pending = records.filter(
    (p) =>
      p.outcome_status === 'pending' && p.target_session <= new Date().toISOString().slice(0, 10),
  );
  const tickers = [...new Set(pending.map((p) => p.ticker))].slice(0, 5);
  const outcomes = (
    await Promise.all(
      tickers.map(async (ticker) => {
        const data = await device.history(ticker, '1y').catch(() => null);
        if (!data) return [];
        return pending
          .filter((p) => p.ticker === ticker)
          .flatMap((p) => {
            const entry = data.bars.find((b) => b.session === p.as_of_session);
            const target = data.bars.find((b) => b.session === p.target_session);
            if (!entry || !target) return [];
            // Keep both prices on the same split/dividend adjustment basis.
            const close = p.as_of_close * (target.close / entry.close);
            return [{ id: Number(p.id), session: p.target_session, close }];
          });
      }),
    )
  )
    .flat()
    .slice(0, 40);
  if (!outcomes.length || !owner || owner !== authSession) return records;
  try {
    await fetchJson<void>(baseUrl, '/predictions/outcomes', {
      method: 'POST',
      body: JSON.stringify({ outcomes }),
    });
    for (const result of outcomes) {
      const p = records.find((r) => Number(r.id) === result.id)!;
      p.realized_close = result.close;
      p.realized_direction = result.close > p.as_of_close ? 'UP' : 'DOWN';
      p.outcome_status = p.direction === p.realized_direction ? 'correct' : 'incorrect';
    }
  } catch {
    /* Retry on the next history refresh. */
  }
  return records;
}

export async function fetchSimilarExperiences(
  baseUrl: string,
  predictionId: number,
): Promise<SimilarHistoricalCase[]> {
  return fetchJson<SimilarHistoricalCase[]>(
    baseUrl,
    `/experiences/similar?prediction_id=${predictionId}&limit=5`,
  );
}

export async function fetchModelsStatus(baseUrl: string): Promise<BackendModelsStatus> {
  return fetchJson<BackendModelsStatus>(baseUrl, '/models/status');
}

// --- Authentication ------------------------------------------------------------

export async function loginRequest(
  baseUrl: string,
  email: string,
  password: string,
): Promise<AuthResponse> {
  return fetchJson<AuthResponse>(
    baseUrl,
    '/auth/login',
    { method: 'POST', body: JSON.stringify({ email, password }) },
    10000,
  );
}

export async function registerRequest(
  baseUrl: string,
  input: { fullName: string; email: string; password: string },
): Promise<AuthResponse> {
  return fetchJson<AuthResponse>(
    baseUrl,
    '/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({
        full_name: input.fullName,
        email: input.email,
        password: input.password,
      }),
    },
    10000,
  );
}

export async function fetchCurrentUser(baseUrl: string): Promise<AuthUser> {
  return fetchJson<AuthUser>(baseUrl, '/auth/me');
}

export async function updateProfileRequest(baseUrl: string, fullName: string): Promise<AuthUser> {
  return fetchJson<AuthUser>(baseUrl, '/auth/me', {
    method: 'PATCH',
    body: JSON.stringify({ full_name: fullName }),
  });
}

export async function changePasswordRequest(
  baseUrl: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await fetchJson<void>(
    baseUrl,
    '/auth/change-password',
    {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    },
    10000,
  );
}

export async function logoutRequest(baseUrl: string): Promise<void> {
  await fetchJson<void>(baseUrl, '/auth/logout', { method: 'POST' }, 4000);
}

// --- Administration ------------------------------------------------------------

export async function fetchAdminStats(baseUrl: string): Promise<AdminStats> {
  return fetchJson<AdminStats>(baseUrl, '/admin/stats');
}

export async function fetchAdminLoginEvents(baseUrl: string): Promise<LoginEvent[]> {
  return fetchJson<LoginEvent[]>(baseUrl, '/admin/login-events?limit=100');
}

export async function fetchAdminUsers(
  baseUrl: string,
  filters: { search?: string; role?: UserRole; status?: 'active' | 'disabled' } = {},
): Promise<AdminUserSummary[]> {
  const params: string[] = [];
  if (filters.search?.trim()) params.push(`search=${encodeURIComponent(filters.search.trim())}`);
  if (filters.role) params.push(`role=${filters.role}`);
  if (filters.status) params.push(`status=${filters.status}`);
  const query = params.length ? `?${params.join('&')}` : '';
  return fetchJson<AdminUserSummary[]>(baseUrl, `/admin/users${query}`);
}

export async function updateAdminUser(
  baseUrl: string,
  userId: number,
  changes: { role?: UserRole; is_active?: boolean },
): Promise<AdminUserSummary> {
  return fetchJson<AdminUserSummary>(baseUrl, `/admin/users/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
  });
}

export async function deleteAdminUser(baseUrl: string, userId: number): Promise<void> {
  await fetchJson<void>(baseUrl, `/admin/users/${userId}`, { method: 'DELETE' });
}
