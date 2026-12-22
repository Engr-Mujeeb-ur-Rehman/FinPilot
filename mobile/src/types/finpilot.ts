export type RiskTolerance = 'conservative' | 'moderate' | 'aggressive';

export type BackendStatus = 'checking' | 'connected' | 'offline';

export type DataSourceStatus = 'provider' | 'cached' | 'sample';

export type IndicatorKey = 'SMA' | 'EMA' | 'RSI' | 'MACD';

export type HistoryPeriod = '1mo' | '3mo' | '6mo' | '1y';

export interface HealthResponse {
  status: string;
  api_version: string;
  mode: string;
}

export interface PreferencesResponse {
  risk_level: RiskTolerance;
  investment_horizon: string | null;
}

export type UserRole = 'user' | 'admin';

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface AuthResponse {
  access_token: string;
  token_type: 'bearer';
  expires_at: string;
  user: AuthUser;
}

export interface AdminUserSummary extends AuthUser {
  portfolio_count: number;
  holding_count: number;
  prediction_count: number;
  active_sessions: number;
}

export interface AdminStats {
  total_users: number;
  active_users: number;
  disabled_users: number;
  admin_users: number;
  new_users_7d: number;
  active_sessions: number;
  total_portfolios: number;
  total_holdings: number;
  total_predictions: number;
  generated_at: string;
}

export interface LoginEvent {
  id: number;
  user_id: number | null;
  email: string;
  outcome: 'success' | 'failed' | 'blocked' | 'disabled';
  created_at: string;
}

export interface StockBar {
  session: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface StockSummary {
  ticker: string;
  companyName: string;
  sector?: string;
  currency: string;
  source: string;
  as_of_session: string;
  last_completed_close: number;
  previous_close: number;
  change_pct: number;
  retrieved_at: string;
  data_status: DataSourceStatus;
  isStale?: boolean;
}

export interface StockHistory {
  ticker: string;
  currency: string;
  source: string;
  period: HistoryPeriod;
  retrieved_at: string;
  bars: StockBar[];
  data_status: DataSourceStatus;
}

export interface ShapDriver {
  feature: string;
  label: string;
  contribution: number; // positive pushes UP, negative pushes DOWN
}

export type SentimentLabel = 'Bullish' | 'Neutral' | 'Bearish';

export type SentimentUnavailableReason =
  | 'not_configured'
  | 'source_unavailable'
  | 'model_unavailable'
  | 'no_valid_headlines'
  | 'service_unavailable'
  | 'sample_data';

export interface SentimentProbabilities {
  positive: number;
  neutral: number;
  negative: number;
}

export interface NewsHeadline {
  provider_id: string | null;
  title: string;
  source: string;
  url: string | null;
  ticker: string;
  published_at: string;
  label: SentimentLabel;
  probabilities: SentimentProbabilities;
}

export interface SentimentSummary {
  available: boolean;
  status: 'available' | 'unavailable';
  reason: SentimentUnavailableReason | null;
  label: SentimentLabel | null;
  score: number | null; // -1 to +1
  headline_count: number;
  model: string | null;
  model_revision: string | null;
  as_of_session: string | null;
  retrieved_at: string | null;
  headlines: NewsHeadline[];
}

export interface StockAnalysis {
  features?: number[];
  historical_loss_fractions?: number[];
  ticker: string;
  companyName: string;
  as_of_session: string;
  target_session: string;
  source: string;
  data_status: DataSourceStatus;
  last_completed_close: number;
  previous_close: number;
  change_pct: number;
  currency: string;
  retrieved_at: string;
  isStale?: boolean;
  prediction: {
    direction: 'UP' | 'DOWN';
    probability_up: number; // 0..1
    confidence_tier?: 'low' | 'moderate' | 'high';
    calibrated: boolean;
    model_version: string;
    model_name?: string;
    model_score_label: string;
  };
  technical: {
    sma_20: number | null;
    sma_50?: number | null;
    ema_12: number | null;
    rsi_14: number | null;
    macd: number | null;
    macd_signal: number | null;
    volatility_20d?: number | null;
  };
  shap: {
    available: boolean;
    model_version: string;
    drivers: ShapDriver[];
  };
  sentiment: SentimentSummary;
}

export type PredictionOutcomeStatus = 'pending' | 'correct' | 'incorrect';

export interface SavedPrediction {
  id: string;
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
  outcome_status: PredictionOutcomeStatus;
  saved_at: string;
}

export interface HoldingItem {
  id: string;
  server_id?: number;
  ticker: string;
  quantity: number;
  average_cost: number;
  target_weight?: number;
}

export interface PortfolioRiskMetrics {
  as_of_session: string;
  lookback_sessions: number;
  frequency: string;
  annualized_volatility: number; // e.g., 0.24 = 24%
  max_single_asset_weight: number; // 0..1
  concentration_level: 'low' | 'moderate' | 'high';
  concentration_label: string;
  total_estimated_value: number;
  holdings_weights: {
    ticker: string;
    weight: number;
    market_value: number;
    last_close: number;
  }[];
  diversification_score?: number;
  expected_annual_return?: number;
  correlation_matrix?: Record<string, Record<string, number>>;
  warnings?: string[];
  data_status: DataSourceStatus;
}

export interface PortfolioOptimizationResult {
  status: 'optimal' | 'infeasible';
  reason?: string;
  max_single_asset_weight_cap: number;
  current_volatility: number;
  suggested_volatility: number;
  current_max_weight: number;
  suggested_max_weight: number;
  current_concentration: string;
  suggested_concentration: string;
  suggested_weights: {
    ticker: string;
    current_weight: number;
    suggested_weight: number;
  }[];
  lookback_sessions: number;
  as_of_session: string;
}

export interface ModelVersionRecord {
  id: string;
  version: string;
  name: string;
  status: 'active' | 'candidate' | 'archived';
  promoted_at: string;
  feature_schema: string;
  notes: string;
}

export interface SimilarHistoricalCase {
  id: string;
  ticker: string;
  matched_session: string;
  similarity_score: number; // 0..1
  regime_summary: string;
  realized_next_return_pct: number;
  realized_direction: 'UP' | 'DOWN';
}

export interface BackendModelSplitMetrics {
  split_name: string;
  evaluation_start: string | null;
  evaluation_end: string | null;
  n_observations: number;
  accuracy: number | null;
  precision_score: number | null;
  recall_score: number | null;
  f1: number | null;
  backtest_return: number | null;
  max_drawdown: number | null;
}

export interface BackendModelVersion {
  id: number;
  name: string;
  version: string;
  status: string;
  feature_schema_version: string;
  training_period_start: string | null;
  training_period_end: string | null;
  created_at: string;
  metrics: BackendModelSplitMetrics[];
}

export interface BackendModelsStatus {
  active_model_version: string | null;
  models: BackendModelVersion[];
  monitoring?: {
    previous_version: string | null;
    candidate_version: string | null;
    candidate_status: string | null;
    last_evaluated_at: string | null;
    last_release_at: string | null;
  } | null;
}
