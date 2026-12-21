from __future__ import annotations

import math

from fastapi import APIRouter, Depends, Query, Response, status

from app.api.deps import CurrentUser, api_error, get_current_user
from app.db.database import get_connection, utc_now
from app.db.repositories import (
    create_user_portfolio,
    delete_holding,
    evaluate_pending_predictions,
    get_models_status,
    get_user_portfolio,
    list_user_portfolios,
    list_user_predictions,
    reset_user_demo_portfolio,
    save_prediction_idempotent,
    update_holding,
    upsert_holding,
)
from app.ml.predictor import RELEASE_DIR, ensure_registered_active_model, explain_direction, predict_direction
from app.ml.lifecycle import monitoring
from app.ml.experiences import similar_experiences
from app.portfolio.analytics import (
    analyze_portfolio,
    default_cap_for_risk,
    optimize_portfolio,
)
from app.schemas.models import (
    HealthResponse,
    Holding,
    HoldingCreateRequest,
    HoldingUpdateRequest,
    ModelsStatusResponse,
    PortfolioAnalyzeRequest,
    PortfolioAnalyzeResponse,
    PortfolioCreateRequest,
    PortfolioOptimizeRequest,
    PortfolioOptimizeResponse,
    PortfolioResponse,
    PredictionBlock,
    PredictionSaveRequest,
    PreferencesResponse,
    PreferencesUpdate,
    SavedPredictionResponse,
    SimilarExperience,
    StockAnalysisResponse,
    StockBar,
    StockHistory,
    StockSummary,
    TechnicalBlock,
)
from app.services.calendar import next_trading_session
from app.services.feature_engineering import InsufficientHistoryError, extract_feature_row
from app.services.market_data import (
    PUBLIC_HISTORY_PERIODS,
    get_latest_quote,
    get_stock_history,
    validate_ticker,
)
from app.services.sentiment import (
    SentimentUnavailableError,
    get_stock_sentiment,
    unavailable_sentiment,
)

router = APIRouter(prefix="/api/v1")


def _as_bar(session_str: str, row) -> StockBar:
    return StockBar(
        session=str(session_str),
        open=round(float(row["Open"]), 4),
        high=round(float(row["High"]), 4),
        low=round(float(row["Low"]), 4),
        close=round(float(row["Close"]), 4),
        volume=int(row["Volume"]),
    )


def _compute_stock_analysis(ticker: str, as_of_session: str | None = None, *, live_news: bool = False) -> tuple[StockAnalysisResponse, dict[str, float], int]:
    symbol = validate_ticker(ticker)
    # Fetch 6mo (~126 trading sessions) so 50-session indicators have full warm-up
    history_res = get_stock_history(symbol, period="6mo")
    try:
        resolved_session, last_row, feature_snapshot = extract_feature_row(
            history_res.frame, as_of_session=as_of_session
        )
    except InsufficientHistoryError as exc:
        raise api_error(400, "INSUFFICIENT_HISTORY", str(exc)) from exc

    loc = history_res.frame.index.get_loc(resolved_session)
    close_val = float(last_row["Close"])
    prev_close = float(history_res.frame.iloc[loc - 1]["Close"]) if loc >= 1 else close_val
    change_pct = ((close_val - prev_close) / prev_close * 100.0) if prev_close > 0 else 0.0

    score = predict_direction(feature_snapshot)
    target_sess = next_trading_session(resolved_session)
    try:
        sentiment = get_stock_sentiment(symbol, resolved_session, live=live_news and as_of_session is None)
    except SentimentUnavailableError:
        sentiment = unavailable_sentiment(
            "service_unavailable",
            as_of_session=resolved_session,
        )
    except Exception:
        # Optional news/model failure must not break technical stock analysis.
        sentiment = unavailable_sentiment(
            "service_unavailable",
            as_of_session=resolved_session,
        )

    response = StockAnalysisResponse(
        ticker=symbol,
        as_of_session=resolved_session,
        target_session=target_sess,
        source=history_res.source,
        data_status=history_res.data_status,
        last_completed_close=round(close_val, 4),
        previous_close=round(prev_close, 4),
        change_pct=round(change_pct, 4),
        currency="USD",
        prediction=PredictionBlock(
            direction=score.direction,  # type: ignore[arg-type]
            probability_up=score.probability_up,
            confidence_tier=score.confidence_tier,  # type: ignore[arg-type]
            calibrated=score.calibrated,
            model_version=score.model_version,
            model_name=score.model_name,
            feature_schema_version=score.feature_schema_version,
            model_score_label=score.model_score_label,
        ),
        technical=TechnicalBlock(
            sma_10=round(float(last_row["sma_10"]), 4),
            sma_20=round(float(last_row["sma_20"]), 4),
            sma_50=round(float(last_row["sma_50"]), 4),
            ema_12=round(float(last_row["ema_12"]), 4),
            ema_26=round(float(last_row["ema_26"]), 4),
            rsi_14=round(float(last_row["rsi_14"]), 2),
            macd=round(float(last_row["macd"]), 4),
            macd_signal=round(float(last_row["macd_signal"]), 4),
            macd_hist=round(float(last_row["macd_hist"]), 4),
            volatility_20d=round(float(last_row["volatility_20d"]), 4),
            bb_width_20d=round(float(last_row["bb_width_20d"]), 4),
            volume_ratio_20d=round(float(last_row["volume_ratio_20d"]), 4),
        ),
        sentiment=sentiment,
        historical_loss_fractions=historical_loss_scenarios(history_res.frame, loc),
        explanation=explain_direction(feature_snapshot, score.model_version),
        retrieved_at=history_res.retrieved_at,
    )
    return response, feature_snapshot, score.model_version_id


def historical_loss_scenarios(frame, last_position: int) -> list[float]:
    """Maximum close-to-entry loss over the next 20 completed sessions."""
    history = frame.iloc[:last_position + 1]["Close"]
    scenarios = []
    for start in range(len(history) - 20):
        window = history.iloc[start:start + 21].tolist()
        if not all(math.isfinite(close) and close > 0 for close in window):
            continue
        sessions = history.index[start:start + 21]
        if any(next_trading_session(str(a)) != str(b) for a, b in zip(sessions, sessions[1:])):
            continue
        scenarios.append(max(0.0, 1 - min(window[1:]) / window[0]))
    return scenarios


# --------------------------------------------------------- health & market


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok", api_version="v1", mode="local-demo")


@router.get("/stocks/{ticker}", response_model=StockSummary)
def stock_summary(ticker: str) -> StockSummary:
    quote = get_latest_quote(ticker)
    return StockSummary(**quote)  # type: ignore[arg-type]


@router.get("/stocks/{ticker}/history", response_model=StockHistory)
def stock_history(ticker: str, period: str = "1mo") -> StockHistory:
    if period not in PUBLIC_HISTORY_PERIODS:
        raise api_error(400, "INVALID_PERIOD", "Use 1mo, 3mo, 6mo, or 1y.")
    result = get_stock_history(ticker, period=period)
    return StockHistory(
        ticker=result.ticker,
        currency="USD",
        source=result.source,
        period=period,
        retrieved_at=result.retrieved_at,
        bars=[_as_bar(str(idx), row) for idx, row in result.frame.iterrows()],
        data_status=result.data_status,
    )


@router.get("/stocks/{ticker}/analysis", response_model=StockAnalysisResponse)
def stock_analysis(ticker: str) -> StockAnalysisResponse:
    """Read-only ML & technical analysis preview (never writes to DB — T-07)."""
    analysis, _, _ = _compute_stock_analysis(ticker, live_news=True)
    return analysis


# ------------------------------------------------------- predictions & models


@router.get("/experiences/similar", response_model=list[SimilarExperience])
def get_similar_experiences(
    prediction_id: int = Query(ge=1),
    limit: int = Query(default=5, ge=1, le=10),
    user: CurrentUser = Depends(get_current_user),
) -> list[SimilarExperience]:
    return [SimilarExperience(**row) for row in similar_experiences(user.id, prediction_id, limit)]


@router.get("/models/status", response_model=ModelsStatusResponse)
def models_status() -> ModelsStatusResponse:
    ensure_registered_active_model()
    return ModelsStatusResponse(**get_models_status(), monitoring=monitoring(RELEASE_DIR))


@router.get("/predictions/history", response_model=list[SavedPredictionResponse])
def predictions_history(
    limit: int = Query(default=20, ge=1, le=100),
    user: CurrentUser = Depends(get_current_user),
) -> list[SavedPredictionResponse]:
    # Opportunistically resolve any matured pending predictions for this user (T-12 & T-13)
    existing = list_user_predictions(user.id, limit=limit)
    pending_tickers = sorted({item["ticker"] for item in existing if item["outcome_status"] == "pending"})
    if pending_tickers:
        price_lookup = {}
        for symbol in pending_tickers:
            try:
                price_lookup[symbol] = get_stock_history(symbol, period="3mo").frame
            except Exception:
                continue
        if price_lookup and evaluate_pending_predictions(price_lookup, user_id=user.id) > 0:
            existing = list_user_predictions(user.id, limit=limit)
    return [SavedPredictionResponse(**row) for row in existing]


@router.get("/predictions/{ticker}", response_model=StockAnalysisResponse)
def prediction_preview(ticker: str) -> StockAnalysisResponse:
    """Roadmap Phase 4A alias for read-only stock direction prediction."""
    analysis, _, _ = _compute_stock_analysis(ticker)
    return analysis


@router.post("/predictions", response_model=SavedPredictionResponse)
def save_prediction(
    payload: PredictionSaveRequest,
    response: Response,
    user: CurrentUser = Depends(get_current_user),
) -> SavedPredictionResponse:
    analysis, feature_snapshot, mv_id = _compute_stock_analysis(
        payload.ticker, as_of_session=payload.as_of_session
    )
    if not payload.save:
        response.status_code = status.HTTP_200_OK
        return SavedPredictionResponse(
            id=0,
            ticker=analysis.ticker,
            as_of_session=analysis.as_of_session,
            target_session=analysis.target_session,
            direction=analysis.prediction.direction,
            probability_up=analysis.prediction.probability_up,
            calibrated=analysis.prediction.calibrated,
            model_version=analysis.prediction.model_version,
            as_of_close=analysis.last_completed_close,
            outcome_status="pending",
            saved_at=analysis.retrieved_at,
            created=False,
        )

    record, created = save_prediction_idempotent(
        user_id=user.id,
        model_version_id=mv_id,
        ticker=analysis.ticker,
        as_of_session=analysis.as_of_session,
        target_session=analysis.target_session,
        as_of_close=analysis.last_completed_close,
        predicted_direction=1 if analysis.prediction.direction == "UP" else 0,
        probability_up=analysis.prediction.probability_up,
        is_calibrated=analysis.prediction.calibrated,
        feature_schema_version=analysis.prediction.feature_schema_version,
        feature_snapshot=feature_snapshot,
    )
    response.status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
    return SavedPredictionResponse(**record, created=created)


# ------------------------------------------------------------ preferences


@router.get("/preferences", response_model=PreferencesResponse)
def get_preferences(user: CurrentUser = Depends(get_current_user)) -> PreferencesResponse:
    with get_connection() as connection:
        row = connection.execute(
            "SELECT risk_level, investment_horizon FROM user_preferences WHERE user_id = ?",
            (user.id,),
        ).fetchone()
    if row is None:
        return PreferencesResponse(risk_level="moderate", investment_horizon="long-term")
    return PreferencesResponse(**dict(row))


@router.put("/preferences", response_model=PreferencesResponse)
def update_preferences(
    payload: PreferencesUpdate, user: CurrentUser = Depends(get_current_user)
) -> PreferencesResponse:
    now = utc_now()
    with get_connection() as connection:
        connection.execute(
            "INSERT INTO user_preferences (user_id, risk_level, investment_horizon, updated_at) "
            "VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET "
            "risk_level = excluded.risk_level, investment_horizon = excluded.investment_horizon, "
            "updated_at = excluded.updated_at",
            (user.id, payload.risk_level, payload.investment_horizon, now),
        )
    return PreferencesResponse(
        risk_level=payload.risk_level,
        investment_horizon=payload.investment_horizon,
    )


# ------------------------------------------------ portfolios & optimization


@router.get("/portfolios", response_model=list[PortfolioResponse])
def list_portfolios(user: CurrentUser = Depends(get_current_user)) -> list[PortfolioResponse]:
    return [PortfolioResponse(**p) for p in list_user_portfolios(user.id)]


@router.post("/portfolios", response_model=PortfolioResponse, status_code=status.HTTP_201_CREATED)
def create_portfolio(
    payload: PortfolioCreateRequest, user: CurrentUser = Depends(get_current_user)
) -> PortfolioResponse:
    return PortfolioResponse(**create_user_portfolio(user.id, payload.name))


@router.post("/portfolios/reset-demo", response_model=PortfolioResponse)
def reset_demo_portfolio(user: CurrentUser = Depends(get_current_user)) -> PortfolioResponse:
    return PortfolioResponse(**reset_user_demo_portfolio(user.id))


@router.get("/portfolios/{portfolio_id}", response_model=PortfolioResponse)
def get_portfolio(
    portfolio_id: int, user: CurrentUser = Depends(get_current_user)
) -> PortfolioResponse:
    return PortfolioResponse(**get_user_portfolio(user.id, portfolio_id))


@router.post(
    "/portfolios/{portfolio_id}/holdings",
    response_model=Holding,
    status_code=status.HTTP_201_CREATED,
)
def add_portfolio_holding(
    portfolio_id: int,
    payload: HoldingCreateRequest,
    user: CurrentUser = Depends(get_current_user),
) -> Holding:
    symbol = validate_ticker(payload.ticker)
    saved = upsert_holding(
        user.id,
        portfolio_id,
        ticker=symbol,
        quantity=payload.quantity,
        average_cost=payload.average_cost,
    )
    return Holding(**saved)


@router.patch("/portfolios/{portfolio_id}/holdings/{holding_id}", response_model=Holding)
def edit_portfolio_holding(
    portfolio_id: int,
    holding_id: int,
    payload: HoldingUpdateRequest,
    user: CurrentUser = Depends(get_current_user),
) -> Holding:
    if payload.quantity is None and payload.average_cost is None:
        raise api_error(400, "EMPTY_UPDATE", "Provide quantity and/or average_cost to update.")
    updated = update_holding(
        user.id,
        portfolio_id,
        holding_id,
        quantity=payload.quantity,
        average_cost=payload.average_cost,
    )
    return Holding(**updated)


@router.delete(
    "/portfolios/{portfolio_id}/holdings/{holding_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_portfolio_holding(
    portfolio_id: int,
    holding_id: int,
    user: CurrentUser = Depends(get_current_user),
) -> Response:
    delete_holding(user.id, portfolio_id, holding_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/portfolios/{portfolio_id}/analyze", response_model=PortfolioAnalyzeResponse)
def analyze_user_portfolio(
    portfolio_id: int,
    payload: PortfolioAnalyzeRequest | None = None,
    user: CurrentUser = Depends(get_current_user),
) -> PortfolioAnalyzeResponse:
    portfolio = get_user_portfolio(user.id, portfolio_id)
    req = payload or PortfolioAnalyzeRequest()
    result = analyze_portfolio(
        portfolio_id,
        portfolio["holdings"],
        lookback_sessions=req.lookback_sessions,
        annualization_factor=req.annualization_factor,
    )
    return PortfolioAnalyzeResponse(**result)


@router.post("/portfolios/{portfolio_id}/optimize", response_model=PortfolioOptimizeResponse)
def optimize_user_portfolio(
    portfolio_id: int,
    payload: PortfolioOptimizeRequest | None = None,
    user: CurrentUser = Depends(get_current_user),
) -> PortfolioOptimizeResponse:
    portfolio = get_user_portfolio(user.id, portfolio_id)
    req = payload or PortfolioOptimizeRequest()

    max_cap = req.max_single_asset_weight
    if max_cap is None:
        prefs = get_preferences(user)
        max_cap = default_cap_for_risk(prefs.risk_level)

    result = optimize_portfolio(
        portfolio_id,
        portfolio["holdings"],
        max_single_asset_weight=max_cap,
        lookback_sessions=req.lookback_sessions,
        annualization_factor=req.annualization_factor,
        long_only=req.long_only,
    )
    return PortfolioOptimizeResponse(**result)
