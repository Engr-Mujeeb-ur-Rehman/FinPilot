"""Comprehensive P1 Core MVP test suite (Phases 4–11 & Test Scenarios T-03..T-19)."""

from __future__ import annotations

from datetime import date, timedelta
import math

import numpy as np
import pandas as pd
import pytest

from app.services.calendar import is_trading_day, next_trading_session
from app.services.feature_engineering import (
    InsufficientHistoryError,
    MODEL_FEATURE_COLUMNS,
    build_labeled_dataset,
    compute_technical_frame,
    extract_feature_row,
)
from app.services.market_data import MarketHistoryResult, clear_market_cache
from conftest import auth_header, register


def make_ohlcv_frame(
    n_sessions: int = 140,
    *,
    seed: int = 7,
    start_price: float = 150.0,
    drift: float = 0.0008,
    vol: float = 0.015,
    start_date: date = date(2026, 1, 2),
) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    sessions: list[str] = []
    cur = start_date
    while len(sessions) < n_sessions:
        if is_trading_day(cur):
            sessions.append(cur.isoformat())
        cur += timedelta(days=1)

    rets = rng.normal(drift, vol, size=n_sessions)
    closes = start_price * np.cumprod(1.0 + rets)
    opens = closes * (1.0 + rng.normal(0.0, 0.003, size=n_sessions))
    highs = np.maximum(opens, closes) * (1.0 + np.abs(rng.normal(0.0, 0.004, size=n_sessions)))
    lows = np.minimum(opens, closes) * (1.0 - np.abs(rng.normal(0.0, 0.004, size=n_sessions)))
    volumes = rng.integers(1_500_000, 8_000_000, size=n_sessions)

    return pd.DataFrame(
        {
            "Open": np.round(opens, 4),
            "High": np.round(highs, 4),
            "Low": np.round(lows, 4),
            "Close": np.round(closes, 4),
            "Volume": volumes,
        },
        index=sessions,
    )


@pytest.fixture()
def stub_market_data(monkeypatch):
    clear_market_cache()
    frames = {
        "AAPL": make_ohlcv_frame(140, seed=11, start_price=190.0, vol=0.016),
        "MSFT": make_ohlcv_frame(140, seed=22, start_price=410.0, vol=0.014),
        "JPM": make_ohlcv_frame(140, seed=33, start_price=200.0, vol=0.013),
        "NVDA": make_ohlcv_frame(140, seed=44, start_price=125.0, vol=0.026),
        "SHORT": make_ohlcv_frame(30, seed=55, start_price=80.0, vol=0.018),
    }

    def _fake_history(ticker: str, period: str = "1y", *, use_cache: bool = True) -> MarketHistoryResult:
        sym = ticker.strip().upper()
        if sym not in frames:
            from app.api.deps import api_error

            raise api_error(404, "TICKER_NOT_FOUND", "No completed market data was found.")
        return MarketHistoryResult(
            ticker=sym,
            frame=frames[sym].copy(),
            source="yfinance",
            data_status="provider",
            retrieved_at="2026-10-16T21:00:00+00:00",
        )

    monkeypatch.setattr("app.services.market_data.get_stock_history", _fake_history)
    monkeypatch.setattr("app.api.routes.get_stock_history", _fake_history)
    monkeypatch.setattr("app.portfolio.analytics.get_stock_history", _fake_history)
    return frames


# --------------------------------------------------- calendar & feature leakage


def test_nyse_calendar_skips_weekends_and_holidays():
    # Friday before Labor Day 2026 (Sep 7, 2026 is 1st Monday of Sep -> holiday!)
    assert next_trading_session("2026-09-04") == "2026-09-08"
    # Day before Independence Day observed (July 4, 2026 is Saturday -> observed Friday July 3)
    assert not is_trading_day(date(2026, 7, 3))
    assert next_trading_session("2026-07-02") == "2026-07-06"
    # Christmas 2026 (Friday Dec 25) -> Monday Dec 28
    assert next_trading_session("2026-12-24") == "2026-12-28"


def test_features_have_zero_future_leakage():
    base = make_ohlcv_frame(100, seed=99)
    mutated = base.copy()
    # Wildly corrupt bars strictly AFTER index 70
    mutated.iloc[71:, mutated.columns.get_loc("Close")] *= 10.0
    mutated.iloc[71:, mutated.columns.get_loc("Volume")] *= 50

    target_date = str(base.index[70])
    _, _, snap_base = extract_feature_row(base, as_of_session=target_date)
    _, _, snap_mutated = extract_feature_row(mutated, as_of_session=target_date)
    assert snap_base == snap_mutated

    # Also verify compute_technical_frame up to row 70 is identical
    f_base = compute_technical_frame(base).loc[target_date, list(MODEL_FEATURE_COLUMNS)]
    f_mut = compute_technical_frame(mutated).loc[target_date, list(MODEL_FEATURE_COLUMNS)]
    pd.testing.assert_series_equal(f_base, f_mut)


def test_labeled_dataset_drops_unlabeled_tail_and_nans():
    frames = {
        "AAPL": make_ohlcv_frame(90, seed=1),
        "MSFT": make_ohlcv_frame(90, seed=2),
    }
    ds = build_labeled_dataset(frames)
    assert not ds.empty
    assert not ds[list(MODEL_FEATURE_COLUMNS)].isna().any().any()
    # Final bar of AAPL has no next close, so it must NOT appear as an as-of session
    last_bar_session = str(frames["AAPL"].index[-1])
    assert last_bar_session not in set(ds["session"])


def test_labeled_dataset_drops_rows_with_missing_next_nyse_session():
    frame = make_ohlcv_frame(90, seed=3)
    missing_session = frame.index[70]
    preceding_session = frame.index[69]
    gapped = frame.drop(index=missing_session)

    dataset = build_labeled_dataset({"AAPL": gapped})
    labeled_sessions = {
        pd.Timestamp(session).date().isoformat() for session in dataset["session"]
    }

    assert pd.Timestamp(preceding_session).date().isoformat() not in labeled_sessions
    for row in dataset.itertuples():
        expected_target = next_trading_session(
            pd.Timestamp(row.session).date().isoformat()
        )
        assert pd.Timestamp(row.target_session).date().isoformat() == expected_target


def test_labeled_dataset_rejects_duplicate_sessions():
    frame = make_ohlcv_frame(70, seed=4)
    duplicate = pd.concat([frame, frame.iloc[[-1]]])

    with pytest.raises(ValueError, match="duplicate sessions"):
        build_labeled_dataset({"AAPL": duplicate})


def test_incomplete_feature_history_is_rejected_t06(client, stub_market_data):
    short_df = stub_market_data["SHORT"]
    with pytest.raises(InsufficientHistoryError):
        extract_feature_row(short_df)

    resp = client.get("/api/v1/stocks/SHORT/analysis")
    assert resp.status_code == 400
    assert resp.json()["detail"]["code"] == "INSUFFICIENT_HISTORY"


# ----------------------------------------- predictions, idempotency & outcomes


def test_stock_analysis_is_side_effect_free_and_honest_t07_t16(client, stub_market_data):
    token = register(client).json()["access_token"]

    r1 = client.get("/api/v1/stocks/AAPL/analysis")
    r2 = client.get("/api/v1/stocks/AAPL/analysis")
    assert r1.status_code == 200 and r2.status_code == 200
    body = r1.json()
    assert body["prediction"]["direction"] in ("UP", "DOWN")
    assert 0.0 <= body["prediction"]["probability_up"] <= 1.0
    assert body["prediction"]["calibrated"] is False
    assert len(body["historical_loss_fractions"]) >= 20
    assert all(0 <= loss <= 1 for loss in body["historical_loss_fractions"])
    # T-16: sentiment is explicitly unavailable rather than fabricated
    assert body["sentiment"]["available"] is False
    assert body["sentiment"]["status"] == "unavailable"
    assert body["sentiment"]["label"] is None
    assert body["sentiment"]["score"] is None
    explanation = body["explanation"]
    if explanation is not None:
        assert explanation["available"] is True
        assert explanation["model_version"] == body["prediction"]["model_version"]
        assert explanation["unit"] == "log_odds"
        assert explanation["method"] == "xgboost_tree_shap"
        assert 1 <= len(explanation["drivers"]) <= 5
        assert all(isinstance(driver["contribution"], float) for driver in explanation["drivers"])

    # T-07: GET analysis twice creates zero saved predictions
    hist = client.get("/api/v1/predictions/history", headers=auth_header(token)).json()
    assert hist == []


def test_save_prediction_idempotency_and_maturation_t08_t12_t13(client, stub_market_data):
    token = register(client).json()["access_token"]
    aapl_df = stub_market_data["AAPL"]
    latest_session = str(aapl_df.index[-1])
    earlier_session = str(aapl_df.index[-5])  # Has completed subsequent bars -> should mature!

    # Save prediction on latest bar -> T-12 remains pending
    first = client.post(
        "/api/v1/predictions",
        json={"ticker": "AAPL", "as_of_session": latest_session, "save": True},
        headers=auth_header(token),
    )
    assert first.status_code == 201
    first_body = first.json()
    assert first_body["created"] is True
    assert first_body["outcome_status"] == "pending"

    # T-08: Saving identical prediction twice returns 200 with the SAME ID
    duplicate = client.post(
        "/api/v1/predictions",
        json={"ticker": "AAPL", "as_of_session": latest_session, "save": True},
        headers=auth_header(token),
    )
    assert duplicate.status_code == 200
    assert duplicate.json()["id"] == first_body["id"]
    assert duplicate.json()["created"] is False

    # Save an older session whose target_session is already in `aapl_df` -> T-13 matures on history read!
    matured_create = client.post(
        "/api/v1/predictions",
        json={"ticker": "AAPL", "as_of_session": earlier_session, "save": True},
        headers=auth_header(token),
    )
    assert matured_create.status_code == 201
    older_id = matured_create.json()["id"]

    history = client.get("/api/v1/predictions/history", headers=auth_header(token)).json()
    assert len(history) == 2
    by_id = {row["id"]: row for row in history}
    assert by_id[first_body["id"]]["outcome_status"] == "pending"
    assert by_id[older_id]["outcome_status"] in ("correct", "incorrect")
    assert by_id[older_id]["realized_close"] is not None


def test_models_status_returns_active_model_and_metrics(client):
    resp = client.get("/api/v1/models/status")
    assert resp.status_code == 200
    data = resp.json()
    assert data["active_model_version"] is not None
    assert any(m["status"] == "active" for m in data["models"])


# ------------------------------------ portfolio CRUD, risk & SciPy optimization


def test_empty_portfolio_analysis_rejected_t09(client, stub_market_data):
    token = register(client).json()["access_token"]
    portfolios = client.get("/api/v1/portfolios", headers=auth_header(token)).json()
    pid = portfolios[0]["id"]

    empty_resp = client.post(f"/api/v1/portfolios/{pid}/analyze", headers=auth_header(token))
    assert empty_resp.status_code == 400
    assert empty_resp.json()["detail"]["code"] == "EMPTY_PORTFOLIO"


def test_portfolio_crud_risk_and_scipy_optimization_t10_t11_t19(client, stub_market_data):
    token = register(client).json()["access_token"]
    pid = client.get("/api/v1/portfolios", headers=auth_header(token)).json()[0]["id"]

    # Add 2 holdings
    h1 = client.post(
        f"/api/v1/portfolios/{pid}/holdings",
        json={"ticker": "AAPL", "quantity": 10, "average_cost": 180},
        headers=auth_header(token),
    )
    h2 = client.post(
        f"/api/v1/portfolios/{pid}/holdings",
        json={"ticker": "MSFT", "quantity": 5, "average_cost": 400},
        headers=auth_header(token),
    )
    assert h1.status_code == 201 and h2.status_code == 201

    # T-10: 2 assets * max 0.40 = 0.80 < 1.0 -> infeasible, no suggested weights!
    infeasible = client.post(
        f"/api/v1/portfolios/{pid}/optimize",
        json={"max_single_asset_weight": 0.40},
        headers=auth_header(token),
    )
    assert infeasible.status_code == 200
    inf_body = infeasible.json()
    assert inf_body["status"] == "infeasible"
    assert inf_body["suggested_weights"] is None

    # Add 3rd holding (JPM) so 3 assets * 0.40 = 1.20 >= 1.0 is feasible!
    h3 = client.post(
        f"/api/v1/portfolios/{pid}/holdings",
        json={"ticker": "JPM", "quantity": 8, "average_cost": 195},
        headers=auth_header(token),
    )
    assert h3.status_code == 201

    # T-11: Valid multi-asset risk analysis returns symmetric covariance/correlation & weights summing to 1
    risk = client.post(f"/api/v1/portfolios/{pid}/analyze", headers=auth_header(token))
    assert risk.status_code == 200
    rbody = risk.json()
    weights_sum = sum(h["current_weight"] for h in rbody["holdings"])
    assert math.isclose(weights_sum, 1.0, abs_tol=1e-3)
    assert rbody["correlation_matrix"]["AAPL"]["MSFT"] == rbody["correlation_matrix"]["MSFT"]["AAPL"]
    assert rbody["correlation_matrix"]["AAPL"]["AAPL"] == 1.0

    # T-19: SciPy optimization with max_single_asset_weight=0.45 produces optimal weights in [0, 0.45] summing to 1
    opt = client.post(
        f"/api/v1/portfolios/{pid}/optimize",
        json={"max_single_asset_weight": 0.45},
        headers=auth_header(token),
    )
    assert opt.status_code == 200
    obody = opt.json()
    assert obody["status"] == "optimal"
    sugg = obody["suggested_weights"]
    assert math.isclose(sum(sugg.values()), 1.0, abs_tol=1e-3)
    assert all(0.0 <= w <= 0.45 + 1e-6 for w in sugg.values())
    assert obody["suggested_annualized_volatility_estimate"] <= obody["current_annualized_volatility_estimate"] + 1e-4

    # Edit & delete holding CRUD
    hid = h3.json()["id"]
    patched = client.patch(
        f"/api/v1/portfolios/{pid}/holdings/{hid}",
        json={"quantity": 12},
        headers=auth_header(token),
    )
    assert patched.status_code == 200 and patched.json()["quantity"] == 12.0
    deleted = client.delete(f"/api/v1/portfolios/{pid}/holdings/{hid}", headers=auth_header(token))
    assert deleted.status_code == 204
