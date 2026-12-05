"""Completed-bar market data retrieval, normalization, and short-TTL caching."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import re
import threading
import time

import pandas as pd
import yfinance as yf

from app.api.deps import api_error
from app.services.calendar import filter_completed_bars

SUPPORTED_TICKER = re.compile(r"^[A-Z]{1,5}$")
ALLOWED_PERIODS = {"1mo", "3mo", "6mo", "1y", "2y", "5y"}
PUBLIC_HISTORY_PERIODS = {"1mo", "3mo", "6mo", "1y"}
REQUIRED_OHLCV_COLUMNS = ("Open", "High", "Low", "Close", "Volume")

CACHE_TTL_SECONDS = 300.0  # 5-minute in-memory quote/history cache


@dataclass
class MarketHistoryResult:
    ticker: str
    frame: pd.DataFrame  # Index: YYYY-MM-DD strings, columns: Open, High, Low, Close, Volume
    source: str
    data_status: str  # 'provider' | 'cached' | 'sample'
    retrieved_at: str


_history_cache: dict[tuple[str, str], tuple[float, pd.DataFrame, str]] = {}
_cache_lock = threading.Lock()


def clear_market_cache() -> None:
    with _cache_lock:
        _history_cache.clear()


def validate_ticker(raw_ticker: str) -> str:
    symbol = raw_ticker.strip().upper()
    if not SUPPORTED_TICKER.fullmatch(symbol):
        raise api_error(400, "INVALID_TICKER", "Enter a valid supported stock symbol (1-5 uppercase letters).")
    return symbol


def normalize_ohlcv_frame(raw: pd.DataFrame) -> pd.DataFrame:
    """Clean, deduplicate, sort chronologically, and normalize dates to YYYY-MM-DD."""
    if raw is None or raw.empty:
        return pd.DataFrame(columns=list(REQUIRED_OHLCV_COLUMNS))

    df = raw.copy()
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = [col[0] for col in df.columns]

    missing = [col for col in REQUIRED_OHLCV_COLUMNS if col not in df.columns]
    if missing:
        return pd.DataFrame(columns=list(REQUIRED_OHLCV_COLUMNS))

    df = df[list(REQUIRED_OHLCV_COLUMNS)].dropna(subset=["Open", "High", "Low", "Close"])
    df["Volume"] = df["Volume"].fillna(0).clip(lower=0)
    df = df[df["Close"] > 0]
    if df.empty:
        return pd.DataFrame(columns=list(REQUIRED_OHLCV_COLUMNS))

    df = df.sort_index()
    df = filter_completed_bars(df)
    if df.empty:
        return pd.DataFrame(columns=list(REQUIRED_OHLCV_COLUMNS))

    session_index = pd.to_datetime(df.index).strftime("%Y-%m-%d")
    df.index = session_index
    df = df[~df.index.duplicated(keep="last")]
    return df


def get_stock_history(ticker: str, period: str = "1y", *, use_cache: bool = True) -> MarketHistoryResult:
    symbol = validate_ticker(ticker)
    if period not in ALLOWED_PERIODS:
        raise api_error(400, "INVALID_PERIOD", "Unsupported history period.")

    cache_key = (symbol, period)
    now_mono = time.monotonic()
    if use_cache:
        with _cache_lock:
            cached = _history_cache.get(cache_key)
            if cached and (now_mono - cached[0]) < CACHE_TTL_SECONDS:
                return MarketHistoryResult(
                    ticker=symbol,
                    frame=cached[1].copy(),
                    source="yfinance",
                    data_status="cached",
                    retrieved_at=cached[2],
                )

    try:
        raw = yf.Ticker(symbol).history(period=period, interval="1d", auto_adjust=True, actions=False)
    except Exception as exc:
        # Serve stale cache if provider fails temporarily.
        with _cache_lock:
            stale = _history_cache.get(cache_key)
        if stale is not None:
            return MarketHistoryResult(
                ticker=symbol,
                frame=stale[1].copy(),
                source="yfinance",
                data_status="cached",
                retrieved_at=stale[2],
            )
        raise api_error(503, "MARKET_DATA_UNAVAILABLE", "Market data is currently unavailable.") from exc

    cleaned = normalize_ohlcv_frame(raw)
    if cleaned.empty:
        raise api_error(404, "TICKER_NOT_FOUND", "No completed market data was found for this ticker.")

    retrieved_at = datetime.now(timezone.utc).isoformat()
    with _cache_lock:
        _history_cache[cache_key] = (now_mono, cleaned.copy(), retrieved_at)

    return MarketHistoryResult(
        ticker=symbol,
        frame=cleaned,
        source="yfinance",
        data_status="provider",
        retrieved_at=retrieved_at,
    )


def get_latest_quote(ticker: str) -> dict[str, object]:
    """Return summary metadata from the latest completed daily bar."""
    result = get_stock_history(ticker, period="1mo")
    last = result.frame.iloc[-1]
    prev_close = float(result.frame.iloc[-2]["Close"]) if len(result.frame) >= 2 else float(last["Close"])
    close_val = float(last["Close"])
    change_pct = ((close_val - prev_close) / prev_close * 100.0) if prev_close > 0 else 0.0
    return {
        "ticker": result.ticker,
        "currency": "USD",
        "source": result.source,
        "as_of_session": str(result.frame.index[-1]),
        "last_completed_close": close_val,
        "previous_close": prev_close,
        "change_pct": round(change_pct, 4),
        "retrieved_at": result.retrieved_at,
        "data_status": result.data_status,
    }
