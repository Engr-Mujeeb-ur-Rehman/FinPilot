from __future__ import annotations

from datetime import datetime
import math
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class HealthResponse(BaseModel):
    status: str
    api_version: str
    mode: str


class PreferencesResponse(BaseModel):
    risk_level: str
    investment_horizon: str | None


class PreferencesUpdate(BaseModel):
    risk_level: str = Field(pattern="^(conservative|moderate|aggressive)$")
    investment_horizon: str | None = None


class Holding(BaseModel):
    id: int | None = None
    portfolio_id: int | None = None
    ticker: str
    quantity: float
    average_cost: float
    created_at: str | None = None
    updated_at: str | None = None


class PortfolioCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class HoldingCreateRequest(BaseModel):
    ticker: str = Field(min_length=1, max_length=10)
    quantity: float = Field(gt=0)
    average_cost: float = Field(ge=0)


class HoldingUpdateRequest(BaseModel):
    quantity: float | None = Field(default=None, gt=0)
    average_cost: float | None = Field(default=None, ge=0)


class PortfolioResponse(BaseModel):
    id: int
    name: str
    created_at: str | None = None
    holdings: list[Holding]


class StockBar(BaseModel):
    session: str
    open: float
    high: float
    low: float
    close: float
    volume: int


class StockSummary(BaseModel):
    ticker: str
    currency: str
    source: str
    as_of_session: str
    last_completed_close: float
    previous_close: float | None = None
    change_pct: float | None = None
    retrieved_at: str
    data_status: str


class StockHistory(BaseModel):
    ticker: str
    currency: str
    source: str
    period: str
    retrieved_at: str
    bars: list[StockBar]
    data_status: str


# ---------------------------------------------------- analysis & predictions


class PredictionBlock(BaseModel):
    direction: Literal["UP", "DOWN"]
    probability_up: float = Field(ge=0.0, le=1.0)
    confidence_tier: Literal["low", "moderate", "high"]
    calibrated: bool
    model_version: str
    model_name: str
    feature_schema_version: str
    model_score_label: str


class TechnicalBlock(BaseModel):
    sma_10: float | None = None
    sma_20: float | None = None
    sma_50: float | None = None
    ema_12: float | None = None
    ema_26: float | None = None
    rsi_14: float | None = None
    macd: float | None = None
    macd_signal: float | None = None
    macd_hist: float | None = None
    volatility_20d: float | None = None
    bb_width_20d: float | None = None
    volume_ratio_20d: float | None = None


SentimentLabel = Literal["Bullish", "Neutral", "Bearish"]
SentimentUnavailableReason = Literal[
    "not_configured",
    "source_unavailable",
    "model_unavailable",
    "no_valid_headlines",
    "service_unavailable",
    "sample_data",
]


class SentimentProbabilities(BaseModel):
    positive: float = Field(ge=0, le=1)
    neutral: float = Field(ge=0, le=1)
    negative: float = Field(ge=0, le=1)

    @model_validator(mode="after")
    def probabilities_sum_to_one(self) -> SentimentProbabilities:
        if not math.isclose(
            self.positive + self.neutral + self.negative,
            1.0,
            rel_tol=0.0,
            abs_tol=0.001,
        ):
            raise ValueError("sentiment probabilities must sum to 1")
        return self


class SentimentHeadlineResponse(BaseModel):
    provider_id: str | None = None
    title: str = Field(min_length=1, max_length=512)
    source: str = Field(min_length=1)
    url: str | None = None
    ticker: str = Field(pattern=r"^[A-Z]{1,5}$")
    published_at: datetime
    label: SentimentLabel
    probabilities: SentimentProbabilities

    @field_validator("published_at")
    @classmethod
    def publication_time_must_be_timezone_aware(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("published_at must include a timezone")
        return value


class SentimentSummary(BaseModel):
    available: bool
    status: Literal["available", "unavailable"]
    reason: SentimentUnavailableReason | None = None
    label: SentimentLabel | None = None
    score: float | None = Field(default=None, ge=-1, le=1)
    headline_count: int = Field(ge=0, le=20)
    model: str | None = None
    model_revision: str | None = None
    as_of_session: str | None = None
    retrieved_at: datetime | None = None
    headlines: list[SentimentHeadlineResponse] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def validate_availability_state(self) -> SentimentSummary:
        if self.available != (self.status == "available"):
            raise ValueError("available and status must agree")

        if self.available:
            if (
                self.reason is not None
                or self.label is None
                or self.score is None
                or self.headline_count == 0
                or self.headline_count != len(self.headlines)
                or self.model is None
                or self.model_revision is None
                or self.as_of_session is None
                or self.retrieved_at is None
            ):
                raise ValueError("available sentiment requires complete model and headline provenance")
            return self

        if (
            self.reason is None
            or self.label is not None
            or self.score is not None
            or self.headline_count != 0
            or self.headlines
        ):
            raise ValueError("unavailable sentiment must not include a label, score, or headlines")
        return self

    @field_validator("retrieved_at")
    @classmethod
    def retrieval_time_must_be_timezone_aware(
        cls, value: datetime | None
    ) -> datetime | None:
        if value is not None and (value.tzinfo is None or value.utcoffset() is None):
            raise ValueError("retrieved_at must include a timezone")
        return value


class StockAnalysisResponse(BaseModel):
    ticker: str
    as_of_session: str
    target_session: str
    source: str
    data_status: str
    last_completed_close: float
    previous_close: float
    change_pct: float
    currency: str
    prediction: PredictionBlock
    technical: TechnicalBlock
    historical_loss_fractions: list[float] = Field(default_factory=list)
    sentiment: SentimentSummary
    explanation: dict | None = None
    retrieved_at: str


class PredictionSaveRequest(BaseModel):
    ticker: str = Field(min_length=1, max_length=10)
    as_of_session: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    save: bool = True


class SavedPredictionResponse(BaseModel):
    id: int
    ticker: str
    as_of_session: str
    target_session: str
    direction: Literal["UP", "DOWN"]
    probability_up: float
    calibrated: bool
    model_version: str
    as_of_close: float
    realized_close: float | None = None
    realized_direction: Literal["UP", "DOWN"] | None = None
    actual_return: float | None = None
    outcome_status: Literal["pending", "correct", "incorrect"]
    saved_at: str
    evaluated_at: str | None = None
    created: bool | None = None


class SimilarExperience(BaseModel):
    id: str
    ticker: str
    matched_session: str
    similarity_score: float = Field(ge=0, le=1)
    regime_summary: str
    realized_next_return_pct: float
    realized_direction: Literal["UP", "DOWN"]


class ModelSplitMetrics(BaseModel):
    split_name: str
    evaluation_start: str | None = None
    evaluation_end: str | None = None
    n_observations: int
    accuracy: float | None = None
    precision_score: float | None = None
    recall_score: float | None = None
    f1: float | None = None
    backtest_return: float | None = None
    max_drawdown: float | None = None


class ModelVersionSummary(BaseModel):
    id: int
    name: str
    version: str
    status: str
    feature_schema_version: str
    training_period_start: str | None = None
    training_period_end: str | None = None
    created_at: str
    metrics: list[ModelSplitMetrics]


class ReleaseMonitoring(BaseModel):
    previous_version: str | None
    candidate_version: str | None
    candidate_status: str | None
    last_evaluated_at: str | None
    last_release_at: str | None


class ModelsStatusResponse(BaseModel):
    active_model_version: str | None
    models: list[ModelVersionSummary]
    monitoring: ReleaseMonitoring | None = None


# ---------------------------------------------- portfolio risk & optimization


class PortfolioAnalyzeRequest(BaseModel):
    lookback_sessions: int = Field(default=252, ge=20, le=504)
    annualization_factor: int = Field(default=252, ge=1, le=365)


class AnalyzedHoldingWeight(BaseModel):
    id: int
    ticker: str
    quantity: float
    average_cost: float
    last_close: float
    market_value: float
    current_weight: float
    expected_annual_return: float


class PortfolioAnalyzeResponse(BaseModel):
    portfolio_id: int
    data_status: str
    as_of_session: str
    lookback_sessions: int
    annualization_factor: int
    total_value: float
    annualized_volatility_estimate: float
    expected_annual_return_estimate: float
    max_weight: float
    concentration_level: Literal["low", "moderate", "high"]
    concentration_label: str
    diversification_score: float
    sector_concentration: dict | None = None
    holdings: list[AnalyzedHoldingWeight]
    covariance_matrix: dict[str, dict[str, float]]
    correlation_matrix: dict[str, dict[str, float]]
    warnings: list[str]


class PortfolioOptimizeRequest(BaseModel):
    method: Literal["min_volatility"] = "min_volatility"
    max_single_asset_weight: float | None = Field(default=None, ge=0.05, le=1.0)
    long_only: bool = True
    lookback_sessions: int = Field(default=252, ge=20, le=504)
    annualization_factor: int = Field(default=252, ge=1, le=365)


class PortfolioOptimizeResponse(BaseModel):
    portfolio_id: int
    status: Literal["optimal", "infeasible"]
    reason: str | None = None
    max_single_asset_weight: float
    as_of_session: str
    lookback_sessions: int
    current_weights: dict[str, float]
    suggested_weights: dict[str, float] | None = None
    current_annualized_volatility_estimate: float
    suggested_annualized_volatility_estimate: float | None = None
    current_max_weight: float
    suggested_max_weight: float | None = None
    current_concentration: str
    suggested_concentration: str | None = None
    warnings: list[str]
