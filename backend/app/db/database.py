from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DB_PATH = ROOT / "data" / "finpilot.sqlite3"
SCHEMA_PATH = ROOT / "docs" / "database-schema.sql"


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database() -> None:
    with get_connection() as connection:
        connection.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        user = connection.execute("SELECT id FROM users LIMIT 1").fetchone()
        if user is None:
            now = utc_now()
            cursor = connection.execute(
                "INSERT INTO users (display_name, created_at) VALUES (?, ?)",
                ("Demo User", now),
            )
            user_id = cursor.lastrowid
            connection.execute(
                "INSERT INTO user_preferences (user_id, risk_level, investment_horizon, updated_at) VALUES (?, ?, ?, ?)",
                (user_id, "moderate", "long-term", now),
            )
            portfolio = connection.execute(
                "INSERT INTO portfolios (user_id, name, created_at) VALUES (?, ?, ?)",
                (user_id, "Demo Portfolio", now),
            )
            connection.execute(
                "INSERT INTO model_versions (name, version, status, artifact_path, feature_schema_version, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                ("baseline", "baseline-v1", "active", "sample/baseline-v1", "p1-v1", now),
            )
            connection.execute(
                "INSERT INTO portfolio_holdings (portfolio_id, ticker, quantity, average_cost, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                (portfolio.lastrowid, "AAPL", 10, 180, now, now),
            )
