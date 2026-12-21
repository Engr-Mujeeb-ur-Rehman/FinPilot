"""Leak-free technical feature engineering for FinPilot (Roadmap Phase 6 & D-05).

All features at session ``t`` depend strictly on completed OHLCV bars at or
before ``t`` (no future fill, no global scaling across test windows). Scale-free
ratios are used as model inputs so equities at different price levels share one
feature schema cleanly.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from app.services.calendar import is_trading_day, next_trading_session

FEATURE_SCHEMA_VERSION = "p1-tech-v1"
MIN_REQUIRED_BARS = 55  # Ensures SMA-50, MACD(12,26,9), RSI-14, and 20d vol are finite

MODEL_FEATURE_COLUMNS: tuple[str, ...] = (
    "return_1d",
    "return_5d",
    "momentum_10d",
    "close_to_sma_10",
    "close_to_sma_20",
    "close_to_sma_50",
    "ema_spread_ratio",
    "rsi_14_scaled",
    "macd_ratio",
    "macd_hist_ratio",
    "volatility_20d",
    "bb_width_20d",
    "bb_position",
    "volume_change_1d",
    "volume_ratio_20d",
)


class InsufficientHistoryError(ValueError):
    """Raised when an OHLCV series has too few completed sessions for full indicators."""


def _compute_rsi_wilder(close: pd.Series, period: int = 14) -> pd.Series:
    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = (-delta).clip(lower=0.0)
    avg_gain = gain.ewm(alpha=1.0 / period, min_periods=period, adjust=False).mean()
    avg_loss = loss.ewm(alpha=1.0 / period, min_periods=period, adjust=False).mean()
    rs = avg_gain / avg_loss.replace(0.0, np.nan)
    rsi = 100.0 - (100.0 / (1.0 + rs))
    rsi = rsi.where(avg_loss > 0, np.where(avg_gain > 0, 100.0, 50.0))
    rsi.iloc[:period] = np.nan
    return rsi


def compute_technical_frame(ohlcv: pd.DataFrame) -> pd.DataFrame:
    """Return a copy of ``ohlcv`` augmented with raw indicators and scale-free ML features."""
    if ohlcv is None or ohlcv.empty:
        return pd.DataFrame()

    df = ohlcv.copy()
    close = df["Close"].astype(float)
    volume = df["Volume"].astype(float)

    # Returns & momentum (Developer A + B)
    df["return_1d"] = close.pct_change(1)
    df["return_5d"] = close.pct_change(5)
    df["momentum_10d"] = close / close.shift(10) - 1.0

    # Moving averages (SMA 10, 20, 50 & EMA 12, 26)
    df["sma_10"] = close.rolling(window=10, min_periods=10).mean()
    df["sma_20"] = close.rolling(window=20, min_periods=20).mean()
    df["sma_50"] = close.rolling(window=50, min_periods=50).mean()
    df["ema_12"] = close.ewm(span=12, min_periods=12, adjust=False).mean()
    df["ema_26"] = close.ewm(span=26, min_periods=26, adjust=False).mean()

    df["close_to_sma_10"] = close / df["sma_10"] - 1.0
    df["close_to_sma_20"] = close / df["sma_20"] - 1.0
    df["close_to_sma_50"] = close / df["sma_50"] - 1.0
    df["ema_spread_ratio"] = (df["ema_12"] - df["ema_26"]) / close

    # RSI-14
    df["rsi_14"] = _compute_rsi_wilder(close, period=14)
    df["rsi_14_scaled"] = (df["rsi_14"] - 50.0) / 50.0

    # MACD (12, 26, 9)
    df["macd"] = df["ema_12"] - df["ema_26"]
    df["macd_signal"] = df["macd"].ewm(span=9, min_periods=9, adjust=False).mean()
    df["macd_hist"] = df["macd"] - df["macd_signal"]
    df["macd_ratio"] = df["macd"] / close
    df["macd_hist_ratio"] = df["macd_hist"] / close

    # Volatility & Bollinger Bands (20-session)
    df["volatility_20d"] = df["return_1d"].rolling(window=20, min_periods=20).std()
    bb_std = close.rolling(window=20, min_periods=20).std()
    df["bb_upper"] = df["sma_20"] + 2.0 * bb_std
    df["bb_lower"] = df["sma_20"] - 2.0 * bb_std
    band_span = (df["bb_upper"] - df["bb_lower"]).replace(0.0, np.nan)
    df["bb_width_20d"] = (df["bb_upper"] - df["bb_lower"]) / df["sma_20"]
    df["bb_position"] = ((close - df["bb_lower"]) / band_span).clip(0.0, 1.0).fillna(0.5)

    # Volume features (clipped against extreme zero/spike division)
    prev_vol = volume.shift(1).replace(0.0, np.nan)
    df["volume_change_1d"] = ((volume - prev_vol) / prev_vol).clip(-0.95, 5.0).fillna(0.0)
    vol_ma_20 = volume.rolling(window=20, min_periods=20).mean().replace(0.0, np.nan)
    df["volume_ratio_20d"] = (volume / vol_ma_20).clip(0.0, 6.0).fillna(1.0)

    return df


def extract_feature_row(
    ohlcv: pd.DataFrame,
    as_of_session: str | None = None,
) -> tuple[str, pd.Series, dict[str, float]]:
    """Extract a validated, NaN-free feature vector at ``as_of_session`` (or latest bar).

    Raises :class:`InsufficientHistoryError` rather than filling incomplete
    rolling windows with future or fabricated values (Test Scenario T-06).
    """
    if ohlcv is None or len(ohlcv) < MIN_REQUIRED_BARS:
        count = 0 if ohlcv is None else len(ohlcv)
        raise InsufficientHistoryError(
            f"At least {MIN_REQUIRED_BARS} completed trading sessions are required to compute "
            f"leak-free technical indicators (received {count})."
        )

    sliced = ohlcv
    if as_of_session is not None:
        if as_of_session not in ohlcv.index:
            raise InsufficientHistoryError(
                f"Session {as_of_session} was not found in completed market history."
            )
        loc = ohlcv.index.get_loc(as_of_session)
        sliced = ohlcv.iloc[: loc + 1]
        if len(sliced) < MIN_REQUIRED_BARS:
            raise InsufficientHistoryError(
                f"Insufficient prior bars before {as_of_session} ({len(sliced)} < {MIN_REQUIRED_BARS})."
            )

    tech = compute_technical_frame(sliced)
    last_row = tech.iloc[-1]
    session_str = str(tech.index[-1])

    feature_values = last_row[list(MODEL_FEATURE_COLUMNS)]
    if feature_values.isna().any() or not np.isfinite(feature_values.to_numpy(dtype=float)).all():
        raise InsufficientHistoryError(
            f"Incomplete indicator window at session {session_str}; refusing to impute missing lookback data."
        )

    snapshot = {col: round(float(last_row[col]), 6) for col in MODEL_FEATURE_COLUMNS}
    return session_str, last_row, snapshot


def build_labeled_dataset(ohlcv_by_ticker: dict[str, pd.DataFrame]) -> pd.DataFrame:
    """Construct a chronological, leak-free supervised dataset across tickers.

    ``shift(-1)`` is applied *strictly* to ``Close`` to form ``target_up`` and
    ``next_return``; class zero means flat or down. The final session of every
    ticker and rows whose next available bar is not the next expected NYSE
    session are dropped, along with warm-up rows containing NaNs.
    """
    frames: list[pd.DataFrame] = []
    for ticker, ohlcv in ohlcv_by_ticker.items():
        if ohlcv is None or len(ohlcv) <= MIN_REQUIRED_BARS:
            continue
        if not ohlcv.index.is_unique:
            raise ValueError(f"{ticker} history contains duplicate sessions")
        ohlcv = ohlcv.sort_index()
        tech = compute_technical_frame(ohlcv)
        next_close = tech["Close"].shift(-1)
        next_session = pd.Series(tech.index, index=tech.index).shift(-1)
        tech["ticker"] = ticker
        tech["session"] = tech.index
        tech["target_session"] = next_session
        tech["next_return"] = (next_close - tech["Close"]) / tech["Close"]
        tech["target_up"] = (next_close > tech["Close"]).astype(float)
        required = list(MODEL_FEATURE_COLUMNS) + ["next_return", "target_session"]
        clean = tech.iloc[:-1].dropna(subset=required).copy()
        session_dates = [pd.Timestamp(value).date().isoformat() for value in tech.index]
        valid_label_indices = [
            tech.index[position]
            for position, (session_date, next_date) in enumerate(
                zip(session_dates, session_dates[1:])
            )
            if is_trading_day(pd.Timestamp(session_date).date())
            and next_date == next_trading_session(session_date)
        ]
        clean = clean.loc[clean.index.isin(valid_label_indices)]
        if clean.empty:
            continue
        clean["target_up"] = clean["target_up"].astype(int)
        frames.append(clean)

    if not frames:
        return pd.DataFrame()

    combined = pd.concat(frames, axis=0, ignore_index=True)
    combined = combined.sort_values(["session", "ticker"], kind="mergesort").reset_index(drop=True)
    return combined
