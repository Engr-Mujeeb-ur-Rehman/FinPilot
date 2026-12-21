"""Portfolio risk diagnostics and SciPy SLSQP optimization (Phases 10 & 11).

Implements:
  - Overlapping completed-session alignment across holdings
  - Asset expected annualized returns, covariance matrix, correlation matrix
  - Portfolio annualized volatility, max weight, HHI, diversification score
  - Long-only minimum-variance optimization via ``scipy.optimize.minimize``
    with explicit feasibility checks (Test Scenarios T-09, T-10, T-11, T-19)
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy.optimize import minimize

from app.api.deps import api_error
from app.services.market_data import get_stock_history

# Decision D-09 single-asset weight caps by risk tolerance
RISK_PROFILE_WEIGHT_CAPS: dict[str, float] = {
    "conservative": 0.30,
    "moderate": 0.40,
    "aggressive": 0.60,
}


def default_cap_for_risk(risk_level: str) -> float:
    return RISK_PROFILE_WEIGHT_CAPS.get(risk_level, 0.40)


def classify_concentration(max_weight: float, n_holdings: int) -> tuple[str, str]:
    if n_holdings <= 1 or max_weight >= 0.45:
        return "high", "High Concentration"
    if max_weight >= 0.30:
        return "moderate", "Moderate Concentration"
    return "low", "Diversified"


def _period_for_lookback(lookback_sessions: int) -> str:
    if lookback_sessions <= 60:
        return "3mo"
    if lookback_sessions <= 125:
        return "6mo"
    if lookback_sessions <= 260:
        return "1y"
    return "2y"


def _load_aligned_prices(
    tickers: list[str],
    lookback_sessions: int,
    price_frames_override: dict[str, pd.DataFrame] | None = None,
) -> tuple[pd.DataFrame, str]:
    period = _period_for_lookback(lookback_sessions)
    series_map: dict[str, pd.Series] = {}
    statuses: set[str] = set()

    for symbol in tickers:
        if price_frames_override is not None and symbol in price_frames_override:
            frame = price_frames_override[symbol]
            statuses.add("sample")
        else:
            res = get_stock_history(symbol, period=period)
            frame = res.frame
            statuses.add(res.data_status)
        series_map[symbol] = frame["Close"].astype(float)

    aligned = pd.DataFrame(series_map).dropna(how="any").sort_index()
    if len(aligned) > lookback_sessions:
        aligned = aligned.iloc[-lookback_sessions:]

    if len(aligned) < 5:
        raise api_error(
            400,
            "INSUFFICIENT_OVERLAPPING_HISTORY",
            "Not enough overlapping completed trading sessions across portfolio holdings.",
        )

    data_status = "sample" if "sample" in statuses else ("cached" if statuses == {"cached"} else "provider")
    return aligned, data_status


def analyze_portfolio(
    portfolio_id: int,
    holdings: list[dict[str, Any]],
    *,
    lookback_sessions: int = 252,
    annualization_factor: int = 252,
    price_frames_override: dict[str, pd.DataFrame] | None = None,
) -> dict[str, Any]:
    if not holdings:
        raise api_error(
            400,
            "EMPTY_PORTFOLIO",
            "Add at least one holding before analyzing portfolio risk.",
        )

    tickers = [str(h["ticker"]).upper() for h in holdings]
    aligned_prices, data_status = _load_aligned_prices(
        tickers, lookback_sessions, price_frames_override=price_frames_override
    )
    latest_prices = aligned_prices.iloc[-1]
    as_of_session = str(aligned_prices.index[-1])

    quantities = np.array([float(h["quantity"]) for h in holdings], dtype=float)
    last_closes = np.array([float(latest_prices[tk]) for tk in tickers], dtype=float)
    market_values = quantities * last_closes
    total_value = float(np.sum(market_values))
    if total_value <= 0:
        raise api_error(400, "EMPTY_PORTFOLIO", "Portfolio market value must be positive.")

    weights = market_values / total_value
    max_weight = float(np.max(weights))
    conc_level, conc_label = classify_concentration(max_weight, len(tickers))

    returns_df = aligned_prices.pct_change().dropna(how="any")
    cov_daily = returns_df.cov().to_numpy(dtype=float)
    corr_matrix = returns_df.corr().fillna(0.0).to_numpy(dtype=float, copy=True)
    # Ensure diagonal of correlation is 1.0 even for zero-variance synthetic series
    np.fill_diagonal(corr_matrix, 1.0)

    port_var_daily = float(weights.T @ cov_daily @ weights)
    annualized_vol = float(np.sqrt(max(port_var_daily, 0.0) * annualization_factor))
    expected_annual_returns = (returns_df.mean().to_numpy(dtype=float) * annualization_factor)
    portfolio_expected_return = float(np.dot(weights, expected_annual_returns))

    # Herfindahl-Hirschman Index (HHI) and normalized diversification score in [0, 1]
    hhi = float(np.sum(weights ** 2))
    n = len(tickers)
    diversification_score = (
        float((1.0 - hhi) / (1.0 - 1.0 / n)) if n > 1 else 0.0
    )

    cov_dict = {
        tickers[i]: {tickers[j]: round(float(cov_daily[i, j] * annualization_factor), 6) for j in range(n)}
        for i in range(n)
    }
    corr_dict = {
        tickers[i]: {tickers[j]: round(float(corr_matrix[i, j]), 4) for j in range(n)}
        for i in range(n)
    }

    warnings = [
        "Risk and return figures are derived from historical completed daily closes and exclude taxes, fees, and slippage.",
    ]
    if n < 3:
        warnings.append("Fewer than 3 holdings present; idiosyncratic single-stock risk remains elevated.")

    return {
        "portfolio_id": portfolio_id,
        "data_status": data_status,
        "as_of_session": as_of_session,
        "lookback_sessions": int(len(returns_df)),
        "annualization_factor": annualization_factor,
        "total_value": round(total_value, 2),
        "annualized_volatility_estimate": round(annualized_vol, 4),
        "expected_annual_return_estimate": round(portfolio_expected_return, 4),
        "max_weight": round(max_weight, 4),
        "concentration_level": conc_level,
        "concentration_label": conc_label,
        "diversification_score": round(max(0.0, min(1.0, diversification_score)), 4),
        "sector_concentration": None,
        "holdings": [
            {
                "id": int(holdings[i]["id"]),
                "ticker": tickers[i],
                "quantity": float(holdings[i]["quantity"]),
                "average_cost": float(holdings[i]["average_cost"]),
                "last_close": round(float(last_closes[i]), 2),
                "market_value": round(float(market_values[i]), 2),
                "current_weight": round(float(weights[i]), 4),
                "expected_annual_return": round(float(expected_annual_returns[i]), 4),
            }
            for i in range(n)
        ],
        "covariance_matrix": cov_dict,
        "correlation_matrix": corr_dict,
        "warnings": warnings,
    }


def optimize_portfolio(
    portfolio_id: int,
    holdings: list[dict[str, Any]],
    *,
    max_single_asset_weight: float,
    lookback_sessions: int = 252,
    annualization_factor: int = 252,
    long_only: bool = True,
    price_frames_override: dict[str, pd.DataFrame] | None = None,
) -> dict[str, Any]:
    if not long_only:
        raise api_error(400, "UNSUPPORTED_CONSTRAINT", "Only long-only portfolios (w >= 0) are supported in MVP.")
    if not (0.05 <= max_single_asset_weight <= 1.0):
        raise api_error(400, "INVALID_MAX_WEIGHT", "max_single_asset_weight must be between 0.05 and 1.0.")

    risk_report = analyze_portfolio(
        portfolio_id,
        holdings,
        lookback_sessions=lookback_sessions,
        annualization_factor=annualization_factor,
        price_frames_override=price_frames_override,
    )

    tickers = [h["ticker"] for h in risk_report["holdings"]]
    current_weights_map = {h["ticker"]: h["current_weight"] for h in risk_report["holdings"]}
    n = len(tickers)
    current_vol = risk_report["annualized_volatility_estimate"]
    current_max_w = risk_report["max_weight"]
    current_conc = risk_report["concentration_label"]

    if n < 2:
        return {
            "portfolio_id": portfolio_id,
            "status": "infeasible",
            "reason": f"At least 2 holdings are required for diversification optimization (currently holding {n}).",
            "max_single_asset_weight": round(max_single_asset_weight, 4),
            "as_of_session": risk_report["as_of_session"],
            "lookback_sessions": risk_report["lookback_sessions"],
            "current_weights": current_weights_map,
            "suggested_weights": None,
            "current_annualized_volatility_estimate": current_vol,
            "suggested_annualized_volatility_estimate": None,
            "current_max_weight": current_max_w,
            "suggested_max_weight": None,
            "current_concentration": current_conc,
            "suggested_concentration": None,
            "warnings": ["Add another uncorrelated asset to enable variance minimization."],
        }

    if n * max_single_asset_weight < 1.0 - 1e-9:
        return {
            "portfolio_id": portfolio_id,
            "status": "infeasible",
            "reason": (
                f"Infeasible constraint: {n} holdings × max weight {max_single_asset_weight:.0%} = "
                f"{n * max_single_asset_weight:.0%}, which cannot sum to 100%."
            ),
            "max_single_asset_weight": round(max_single_asset_weight, 4),
            "as_of_session": risk_report["as_of_session"],
            "lookback_sessions": risk_report["lookback_sessions"],
            "current_weights": current_weights_map,
            "suggested_weights": None,
            "current_annualized_volatility_estimate": current_vol,
            "suggested_annualized_volatility_estimate": None,
            "current_max_weight": current_max_w,
            "suggested_max_weight": None,
            "current_concentration": current_conc,
            "suggested_concentration": None,
            "warnings": [
                "Increase the single-asset cap or add more holdings so n * max_single_asset_weight >= 1.0."
            ],
        }

    aligned_prices, _ = _load_aligned_prices(
        tickers, lookback_sessions, price_frames_override=price_frames_override
    )
    returns_df = aligned_prices.pct_change().dropna(how="any")
    cov_annual = returns_df.cov().to_numpy(dtype=float) * annualization_factor
    # Tiny ridge term guarantees positive-definite objective when series are nearly collinear
    cov_reg = cov_annual + np.eye(n) * 1e-8

    def objective(w: np.ndarray) -> float:
        return float(w.T @ cov_reg @ w)

    def jacobian(w: np.ndarray) -> np.ndarray:
        return 2.0 * (cov_reg @ w)

    x0 = np.full(n, 1.0 / n, dtype=float)
    bounds = [(0.0, float(max_single_asset_weight)) for _ in range(n)]
    constraints = ({"type": "eq", "fun": lambda w: float(np.sum(w) - 1.0)},)

    sol = minimize(
        objective,
        x0,
        method="SLSQP",
        jac=jacobian,
        bounds=bounds,
        constraints=constraints,
        options={"ftol": 1e-10, "maxiter": 300},
    )

    if not sol.success or sol.x is None or not np.all(np.isfinite(sol.x)):
        return {
            "portfolio_id": portfolio_id,
            "status": "infeasible",
            "reason": f"Optimizer did not converge: {sol.message}",
            "max_single_asset_weight": round(max_single_asset_weight, 4),
            "as_of_session": risk_report["as_of_session"],
            "lookback_sessions": risk_report["lookback_sessions"],
            "current_weights": current_weights_map,
            "suggested_weights": None,
            "current_annualized_volatility_estimate": current_vol,
            "suggested_annualized_volatility_estimate": None,
            "current_max_weight": current_max_w,
            "suggested_max_weight": None,
            "current_concentration": current_conc,
            "suggested_concentration": None,
            "warnings": ["Optimization failed to find a valid feasible point."],
        }

    raw_w = np.clip(sol.x, 0.0, max_single_asset_weight)
    raw_w = raw_w / np.sum(raw_w)

    # Round to 4 decimals while preserving exact sum == 1.0000 and 0 <= w_i <= max_single_asset_weight
    rounded = np.round(raw_w, 4)
    residual = round(1.0 - float(np.sum(rounded)), 4)
    if abs(residual) > 0:
        # Adjust an index that can absorb residual without violating [0, max_single_asset_weight]
        order = np.argsort(-rounded if residual < 0 else rounded)
        for idx in order:
            candidate_val = round(float(rounded[idx]) + residual, 4)
            if 0.0 <= candidate_val <= max_single_asset_weight + 1e-9:
                rounded[idx] = candidate_val
                break

    sugg_vol = float(np.sqrt(max(float(rounded.T @ cov_annual @ rounded), 0.0)))
    sugg_max_w = float(np.max(rounded))
    _, sugg_conc = classify_concentration(sugg_max_w, n)

    return {
        "portfolio_id": portfolio_id,
        "status": "optimal",
        "reason": None,
        "max_single_asset_weight": round(max_single_asset_weight, 4),
        "as_of_session": risk_report["as_of_session"],
        "lookback_sessions": risk_report["lookback_sessions"],
        "current_weights": current_weights_map,
        "suggested_weights": {tickers[i]: float(rounded[i]) for i in range(n)},
        "current_annualized_volatility_estimate": current_vol,
        "suggested_annualized_volatility_estimate": round(sugg_vol, 4),
        "current_max_weight": current_max_w,
        "suggested_max_weight": round(sugg_max_w, 4),
        "current_concentration": current_conc,
        "suggested_concentration": sugg_conc,
        "warnings": [
            "Hypothetical minimum-variance allocation only. Historical covariance does not guarantee future risk reduction."
        ],
    }
