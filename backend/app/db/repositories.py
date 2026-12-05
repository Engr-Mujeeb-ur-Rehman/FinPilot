"""SQLite CRUD repositories for portfolios, holdings, predictions, and models (Phase 5)."""

from __future__ import annotations

import json
import sqlite3
from typing import Any

import pandas as pd

from app.api.deps import api_error
from app.db.database import get_connection, utc_now

DEMO_RESET_HOLDINGS: tuple[tuple[str, float, float], ...] = (
    ("AAPL", 14.0, 182.50),
    ("MSFT", 6.0, 398.00),
    ("JPM", 8.0, 196.40),
    ("NVDA", 9.0, 118.20),
)


# ------------------------------------------------------------------ portfolios


def _holdings_for_portfolio(conn: sqlite3.Connection, portfolio_id: int) -> list[dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT id, portfolio_id, ticker, quantity, average_cost, created_at, updated_at
        FROM portfolio_holdings
        WHERE portfolio_id = ?
        ORDER BY ticker
        """,
        (portfolio_id,),
    ).fetchall()
    return [dict(r) for r in rows]


def list_user_portfolios(user_id: int) -> list[dict[str, Any]]:
    with get_connection() as conn:
        portfolios = conn.execute(
            "SELECT id, name, created_at FROM portfolios WHERE user_id = ? ORDER BY id",
            (user_id,),
        ).fetchall()
        return [
            {
                "id": p["id"],
                "name": p["name"],
                "created_at": p["created_at"],
                "holdings": _holdings_for_portfolio(conn, p["id"]),
            }
            for p in portfolios
        ]


def get_user_portfolio(user_id: int, portfolio_id: int) -> dict[str, Any]:
    with get_connection() as conn:
        p = conn.execute(
            "SELECT id, name, created_at FROM portfolios WHERE id = ? AND user_id = ?",
            (portfolio_id, user_id),
        ).fetchone()
        if p is None:
            raise api_error(404, "PORTFOLIO_NOT_FOUND", "Portfolio not found.")
        return {
            "id": p["id"],
            "name": p["name"],
            "created_at": p["created_at"],
            "holdings": _holdings_for_portfolio(conn, p["id"]),
        }


def create_user_portfolio(user_id: int, name: str) -> dict[str, Any]:
    cleaned = " ".join(name.split())
    if not 1 <= len(cleaned) <= 80:
        raise api_error(400, "INVALID_PORTFOLIO_NAME", "Portfolio name must be 1-80 characters.")
    now = utc_now()
    with get_connection() as conn:
        cursor = conn.execute(
            "INSERT INTO portfolios (user_id, name, created_at) VALUES (?, ?, ?)",
            (user_id, cleaned, now),
        )
        pid = int(cursor.lastrowid)
        return {"id": pid, "name": cleaned, "created_at": now, "holdings": []}


def upsert_holding(
    user_id: int,
    portfolio_id: int,
    *,
    ticker: str,
    quantity: float,
    average_cost: float,
) -> dict[str, Any]:
    if quantity <= 0:
        raise api_error(400, "INVALID_QUANTITY", "Holding quantity must be greater than zero.")
    if average_cost < 0:
        raise api_error(400, "INVALID_COST", "Average cost cannot be negative.")
    now = utc_now()
    with get_connection() as conn:
        owner = conn.execute(
            "SELECT 1 FROM portfolios WHERE id = ? AND user_id = ?",
            (portfolio_id, user_id),
        ).fetchone()
        if owner is None:
            raise api_error(404, "PORTFOLIO_NOT_FOUND", "Portfolio not found.")

        conn.execute(
            """
            INSERT INTO portfolio_holdings (portfolio_id, ticker, quantity, average_cost, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(portfolio_id, ticker) DO UPDATE SET
                quantity = excluded.quantity,
                average_cost = excluded.average_cost,
                updated_at = excluded.updated_at
            """,
            (portfolio_id, ticker, quantity, average_cost, now, now),
        )
        row = conn.execute(
            """
            SELECT id, portfolio_id, ticker, quantity, average_cost, created_at, updated_at
            FROM portfolio_holdings WHERE portfolio_id = ? AND ticker = ?
            """,
            (portfolio_id, ticker),
        ).fetchone()
        return dict(row)


def update_holding(
    user_id: int,
    portfolio_id: int,
    holding_id: int,
    *,
    quantity: float | None = None,
    average_cost: float | None = None,
) -> dict[str, Any]:
    with get_connection() as conn:
        existing = conn.execute(
            """
            SELECT h.id, h.portfolio_id, h.ticker, h.quantity, h.average_cost, h.created_at, h.updated_at
            FROM portfolio_holdings h
            JOIN portfolios p ON p.id = h.portfolio_id
            WHERE h.id = ? AND h.portfolio_id = ? AND p.user_id = ?
            """,
            (holding_id, portfolio_id, user_id),
        ).fetchone()
        if existing is None:
            raise api_error(404, "HOLDING_NOT_FOUND", "Holding not found.")

        next_qty = float(existing["quantity"]) if quantity is None else float(quantity)
        next_cost = float(existing["average_cost"]) if average_cost is None else float(average_cost)
        if next_qty <= 0:
            raise api_error(400, "INVALID_QUANTITY", "Holding quantity must be greater than zero.")
        if next_cost < 0:
            raise api_error(400, "INVALID_COST", "Average cost cannot be negative.")

        now = utc_now()
        conn.execute(
            "UPDATE portfolio_holdings SET quantity = ?, average_cost = ?, updated_at = ? WHERE id = ?",
            (next_qty, next_cost, now, holding_id),
        )
        updated = conn.execute(
            "SELECT id, portfolio_id, ticker, quantity, average_cost, created_at, updated_at FROM portfolio_holdings WHERE id = ?",
            (holding_id,),
        ).fetchone()
        return dict(updated)


def delete_holding(user_id: int, portfolio_id: int, holding_id: int) -> None:
    with get_connection() as conn:
        existing = conn.execute(
            """
            SELECT h.id FROM portfolio_holdings h
            JOIN portfolios p ON p.id = h.portfolio_id
            WHERE h.id = ? AND h.portfolio_id = ? AND p.user_id = ?
            """,
            (holding_id, portfolio_id, user_id),
        ).fetchone()
        if existing is None:
            raise api_error(404, "HOLDING_NOT_FOUND", "Holding not found.")
        conn.execute("DELETE FROM portfolio_holdings WHERE id = ?", (holding_id,))


def reset_user_demo_portfolio(user_id: int) -> dict[str, Any]:
    """Restore default practice holdings and Moderate risk preference for a user."""
    now = utc_now()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO user_preferences (user_id, risk_level, investment_horizon, updated_at)
            VALUES (?, 'moderate', 'long-term', ?)
            ON CONFLICT(user_id) DO UPDATE SET
                risk_level = 'moderate',
                investment_horizon = 'long-term',
                updated_at = excluded.updated_at
            """,
            (user_id, now),
        )
        p = conn.execute(
            "SELECT id, name, created_at FROM portfolios WHERE user_id = ? ORDER BY id LIMIT 1",
            (user_id,),
        ).fetchone()
        if p is None:
            cur = conn.execute(
                "INSERT INTO portfolios (user_id, name, created_at) VALUES (?, 'Demo Portfolio', ?)",
                (user_id, now),
            )
            pid = int(cur.lastrowid)
            pname = "Demo Portfolio"
            pcreated = now
        else:
            pid = int(p["id"])
            pname = str(p["name"])
            pcreated = str(p["created_at"])
            conn.execute("DELETE FROM portfolio_holdings WHERE portfolio_id = ?", (pid,))

        for ticker, qty, cost in DEMO_RESET_HOLDINGS:
            conn.execute(
                """
                INSERT INTO portfolio_holdings (portfolio_id, ticker, quantity, average_cost, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (pid, ticker, qty, cost, now, now),
            )
        return {
            "id": pid,
            "name": pname,
            "created_at": pcreated,
            "holdings": _holdings_for_portfolio(conn, pid),
        }


# ---------------------------------------------------------------- predictions


PREDICTION_JOIN_SQL = """
SELECT
    p.id, p.user_id, p.ticker, p.as_of_session, p.target_session,
    p.as_of_close, p.predicted_direction, p.probability_up, p.is_calibrated,
    p.feature_schema_version, p.created_at,
    mv.version AS model_version,
    o.target_close, o.actual_direction, o.actual_return, o.is_correct, o.evaluated_at
FROM predictions p
JOIN model_versions mv ON mv.id = p.model_version_id
LEFT JOIN prediction_outcomes o ON o.prediction_id = p.id
"""


def _format_prediction_row(row: sqlite3.Row) -> dict[str, Any]:
    pred_dir = "UP" if int(row["predicted_direction"]) == 1 else "DOWN"
    if row["is_correct"] is None:
        outcome_status = "pending"
        realized_close = None
        realized_dir = None
        actual_return = None
    else:
        outcome_status = "correct" if int(row["is_correct"]) == 1 else "incorrect"
        realized_close = float(row["target_close"])
        realized_dir = "UP" if int(row["actual_direction"]) == 1 else "DOWN"
        actual_return = float(row["actual_return"])

    return {
        "id": int(row["id"]),
        "ticker": str(row["ticker"]),
        "as_of_session": str(row["as_of_session"]),
        "target_session": str(row["target_session"]),
        "direction": pred_dir,
        "probability_up": float(row["probability_up"]),
        "calibrated": bool(row["is_calibrated"]),
        "model_version": str(row["model_version"]),
        "as_of_close": float(row["as_of_close"]),
        "realized_close": realized_close,
        "realized_direction": realized_dir,
        "actual_return": actual_return,
        "outcome_status": outcome_status,
        "saved_at": str(row["created_at"]),
        "evaluated_at": row["evaluated_at"],
    }


def save_prediction_idempotent(
    *,
    user_id: int,
    model_version_id: int,
    ticker: str,
    as_of_session: str,
    target_session: str,
    as_of_close: float,
    predicted_direction: int,
    probability_up: float,
    is_calibrated: bool,
    feature_schema_version: str,
    feature_snapshot: dict[str, float],
) -> tuple[dict[str, Any], bool]:
    """Persist a prediction once; return ``(record, created)`` (Test Scenario T-08)."""
    now = utc_now()
    with get_connection() as conn:
        existing = conn.execute(
            PREDICTION_JOIN_SQL
            + " WHERE p.user_id = ? AND p.ticker = ? AND p.as_of_session = ? AND p.model_version_id = ?",
            (user_id, ticker, as_of_session, model_version_id),
        ).fetchone()
        if existing is not None:
            return _format_prediction_row(existing), False

        cursor = conn.execute(
            """
            INSERT INTO predictions
                (user_id, model_version_id, ticker, as_of_session, target_session,
                 as_of_close, predicted_direction, probability_up, is_calibrated,
                 feature_schema_version, feature_snapshot_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                model_version_id,
                ticker,
                as_of_session,
                target_session,
                as_of_close,
                predicted_direction,
                probability_up,
                int(is_calibrated),
                feature_schema_version,
                json.dumps(feature_snapshot, sort_keys=True),
                now,
            ),
        )
        new_id = int(cursor.lastrowid)
        created_row = conn.execute(
            PREDICTION_JOIN_SQL + " WHERE p.id = ?",
            (new_id,),
        ).fetchone()
        return _format_prediction_row(created_row), True


def evaluate_pending_predictions(
    price_lookup: dict[str, pd.DataFrame],
    *,
    user_id: int | None = None,
) -> int:
    """Resolve matured predictions whose ``target_session`` has a completed close (T-12 & T-13)."""
    now = utc_now()
    resolved_count = 0
    with get_connection() as conn:
        sql = """
        SELECT p.id, p.ticker, p.target_session, p.as_of_close, p.predicted_direction
        FROM predictions p
        LEFT JOIN prediction_outcomes o ON o.prediction_id = p.id
        WHERE o.prediction_id IS NULL
        """
        params: tuple[Any, ...] = ()
        if user_id is not None:
            sql += " AND p.user_id = ?"
            params = (user_id,)
        pending = conn.execute(sql, params).fetchall()

        for row in pending:
            frame = price_lookup.get(str(row["ticker"]))
            if frame is None or frame.empty:
                continue
            target_sess = str(row["target_session"])
            # Match exact target_session, or the first completed trading session >= target_session
            eligible = frame.loc[frame.index >= target_sess]
            if eligible.empty:
                continue
            target_close = float(eligible.iloc[0]["Close"])
            as_of_close = float(row["as_of_close"])
            actual_dir = 1 if target_close > as_of_close else 0
            actual_ret = (target_close - as_of_close) / as_of_close
            is_correct = 1 if actual_dir == int(row["predicted_direction"]) else 0

            conn.execute(
                """
                INSERT OR IGNORE INTO prediction_outcomes
                    (prediction_id, target_close, actual_direction, actual_return, is_correct, evaluated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    int(row["id"]),
                    round(target_close, 4),
                    actual_dir,
                    round(actual_ret, 6),
                    is_correct,
                    now,
                ),
            )
            resolved_count += 1
    return resolved_count


def list_user_predictions(user_id: int, limit: int = 30) -> list[dict[str, Any]]:
    capped = max(1, min(limit, 100))
    with get_connection() as conn:
        rows = conn.execute(
            PREDICTION_JOIN_SQL + " WHERE p.user_id = ? ORDER BY p.created_at DESC, p.id DESC LIMIT ?",
            (user_id, capped),
        ).fetchall()
        return [_format_prediction_row(r) for r in rows]


def get_models_status() -> dict[str, Any]:
    with get_connection() as conn:
        versions = conn.execute(
            """
            SELECT id, name, version, status, artifact_path, feature_schema_version,
                   training_period_start, training_period_end, created_at
            FROM model_versions
            ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'candidate' THEN 1 ELSE 2 END, id DESC
            """
        ).fetchall()

        version_items: list[dict[str, Any]] = []
        active_version: str | None = None
        for v in versions:
            if v["status"] == "active":
                active_version = str(v["version"])
            metrics_rows = conn.execute(
                """
                SELECT split_name, evaluation_start, evaluation_end, n_observations,
                       accuracy, precision_score, recall_score, f1, backtest_return, max_drawdown
                FROM model_metrics
                WHERE model_version_id = ?
                ORDER BY split_name
                """,
                (v["id"],),
            ).fetchall()
            version_items.append(
                {
                    "id": int(v["id"]),
                    "name": str(v["name"]),
                    "version": str(v["version"]),
                    "status": str(v["status"]),
                    "feature_schema_version": str(v["feature_schema_version"]),
                    "training_period_start": v["training_period_start"],
                    "training_period_end": v["training_period_end"],
                    "created_at": str(v["created_at"]),
                    "metrics": [dict(m) for m in metrics_rows],
                }
            )

        return {
            "active_model_version": active_version,
            "models": version_items,
        }
