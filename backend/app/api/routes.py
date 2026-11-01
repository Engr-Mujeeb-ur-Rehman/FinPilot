from __future__ import annotations

from datetime import datetime, timezone
import re

from fastapi import APIRouter, HTTPException
import yfinance as yf

from app.db.database import get_connection, utc_now
from app.schemas.models import (
    HealthResponse,
    Holding,
    PortfolioResponse,
    PreferencesResponse,
    PreferencesUpdate,
    StockBar,
    StockHistory,
    StockSummary,
)

router = APIRouter(prefix="/api/v1")
SUPPORTED_TICKER = re.compile(r"^[A-Z]{1,5}$")


def load_history(ticker: str, period: str):
    symbol = ticker.strip().upper()
    if not SUPPORTED_TICKER.fullmatch(symbol):
        raise HTTPException(status_code=400, detail={"code": "INVALID_TICKER", "message": "Enter a valid supported stock symbol."})
    try:
        history = yf.Ticker(symbol).history(period=period, interval="1d", auto_adjust=True, actions=False)
    except Exception as exc:
        raise HTTPException(status_code=503, detail={"code": "MARKET_DATA_UNAVAILABLE", "message": "Market data is currently unavailable."}) from exc
    if history.empty:
        raise HTTPException(status_code=404, detail={"code": "TICKER_NOT_FOUND", "message": "No completed market data was found for this ticker."})
    return symbol, history


def as_bar(index, row) -> StockBar:
    return StockBar(
        session=index.strftime("%Y-%m-%d"),
        open=float(row["Open"]),
        high=float(row["High"]),
        low=float(row["Low"]),
        close=float(row["Close"]),
        volume=int(row["Volume"]),
    )


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok", api_version="v1", mode="local-demo")


@router.get("/stocks/{ticker}", response_model=StockSummary)
def stock_summary(ticker: str) -> StockSummary:
    symbol, history = load_history(ticker, "1mo")
    last = history.iloc[-1]
    return StockSummary(
        ticker=symbol,
        currency="USD",
        source="yfinance",
        as_of_session=history.index[-1].strftime("%Y-%m-%d"),
        last_completed_close=float(last["Close"]),
        retrieved_at=datetime.now(timezone.utc).isoformat(),
        data_status="provider",
    )


@router.get("/stocks/{ticker}/history", response_model=StockHistory)
def stock_history(ticker: str, period: str = "1mo") -> StockHistory:
    allowed_periods = {"1mo", "3mo", "6mo", "1y"}
    if period not in allowed_periods:
        raise HTTPException(status_code=400, detail={"code": "INVALID_PERIOD", "message": "Use 1mo, 3mo, 6mo, or 1y."})
    symbol, history = load_history(ticker, period)
    return StockHistory(
        ticker=symbol,
        currency="USD",
        source="yfinance",
        period=period,
        retrieved_at=datetime.now(timezone.utc).isoformat(),
        bars=[as_bar(index, row) for index, row in history.iterrows()],
        data_status="provider",
    )


@router.get("/preferences", response_model=PreferencesResponse)
def get_preferences() -> PreferencesResponse:
    with get_connection() as connection:
        row = connection.execute(
            "SELECT risk_level, investment_horizon FROM user_preferences WHERE user_id = 1"
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Demo preferences not found")
    return PreferencesResponse(**dict(row))


@router.put("/preferences", response_model=PreferencesResponse)
def update_preferences(payload: PreferencesUpdate) -> PreferencesResponse:
    now = utc_now()
    with get_connection() as connection:
        connection.execute(
            "UPDATE user_preferences SET risk_level = ?, investment_horizon = ?, updated_at = ? WHERE user_id = 1",
            (payload.risk_level, payload.investment_horizon, now),
        )
    return PreferencesResponse(
        risk_level=payload.risk_level,
        investment_horizon=payload.investment_horizon,
    )


@router.get("/portfolios/{portfolio_id}", response_model=PortfolioResponse)
def get_portfolio(portfolio_id: int) -> PortfolioResponse:
    with get_connection() as connection:
        portfolio = connection.execute(
            "SELECT id, name FROM portfolios WHERE id = ? AND user_id = 1",
            (portfolio_id,),
        ).fetchone()
        if portfolio is None:
            raise HTTPException(status_code=404, detail="Portfolio not found")
        holdings = connection.execute(
            "SELECT ticker, quantity, average_cost FROM portfolio_holdings WHERE portfolio_id = ? ORDER BY ticker",
            (portfolio_id,),
        ).fetchall()
    return PortfolioResponse(
        id=portfolio["id"],
        name=portfolio["name"],
        holdings=[Holding(**dict(row)) for row in holdings],
    )


@router.get("/portfolios", response_model=list[PortfolioResponse])
def list_portfolios() -> list[PortfolioResponse]:
    with get_connection() as connection:
        portfolio_ids = connection.execute(
            "SELECT id FROM portfolios WHERE user_id = 1 ORDER BY id"
        ).fetchall()
    return [get_portfolio(row["id"]) for row in portfolio_ids]
