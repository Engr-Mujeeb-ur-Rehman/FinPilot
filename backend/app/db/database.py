from __future__ import annotations

import logging
import os
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.core.security import hash_password

logger = logging.getLogger("finpilot.db")

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_DB_PATH = ROOT / "data" / "finpilot.sqlite3"
SCHEMA_PATH = ROOT / "docs" / "database-schema.sql"

# Local demo accounts. Override with environment variables before sharing a build.
DEFAULT_DEMO_EMAIL = "demo@finpilot.local"
DEFAULT_DEMO_PASSWORD = "Demo@12345"
DEFAULT_ADMIN_EMAIL = "admin@finpilot.local"
DEFAULT_ADMIN_PASSWORD = "Admin@12345"

# Columns added to the original single-user ``users`` table for authentication.
USER_AUTH_COLUMNS: dict[str, str] = {
    "email": "TEXT",
    "password_hash": "TEXT",
    "role": "TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin'))",
    "is_active": "INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))",
    "last_login_at": "TEXT",
}


class _ClosingConnection(sqlite3.Connection):
    """Connection whose ``with`` block commits/rolls back *and* closes."""

    def __exit__(self, exc_type, exc, tb):  # type: ignore[override]
        try:
            return super().__exit__(exc_type, exc, tb)
        finally:
            self.close()


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def db_path() -> Path:
    override = os.getenv("FINPILOT_DB_PATH")
    return Path(override) if override else DEFAULT_DB_PATH


def get_connection() -> sqlite3.Connection:
    path = db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, factory=_ClosingConnection)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def _credentials(prefix: str, default_email: str, default_password: str) -> tuple[str, str]:
    email = os.getenv(f"FINPILOT_{prefix}_EMAIL", default_email).strip().lower()
    password = os.getenv(f"FINPILOT_{prefix}_PASSWORD", default_password)
    if password == default_password:
        logger.warning(
            "Using the default %s password for %s. Set FINPILOT_%s_PASSWORD to change it.",
            prefix.lower(),
            email,
            prefix,
        )
    return email, password


def _migrate_users(connection: sqlite3.Connection) -> None:
    existing = {row["name"] for row in connection.execute("PRAGMA table_info(users)")}
    for column, ddl in USER_AUTH_COLUMNS.items():
        if column not in existing:
            connection.execute(f"ALTER TABLE users ADD COLUMN {column} {ddl}")
    connection.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL"
    )


def create_user_workspace(
    connection: sqlite3.Connection,
    user_id: int,
    now: str,
    *,
    portfolio_name: str = "My Portfolio",
    seed_demo_holding: bool = False,
) -> None:
    """Idempotently create default preferences and a first portfolio for a user."""
    connection.execute(
        "INSERT OR IGNORE INTO user_preferences (user_id, risk_level, investment_horizon, updated_at) "
        "VALUES (?, 'moderate', 'long-term', ?)",
        (user_id, now),
    )
    has_portfolio = connection.execute(
        "SELECT 1 FROM portfolios WHERE user_id = ? LIMIT 1", (user_id,)
    ).fetchone()
    if has_portfolio:
        return
    cursor = connection.execute(
        "INSERT INTO portfolios (user_id, name, created_at) VALUES (?, ?, ?)",
        (user_id, portfolio_name, now),
    )
    if seed_demo_holding:
        connection.execute(
            "INSERT INTO portfolio_holdings (portfolio_id, ticker, quantity, average_cost, created_at, updated_at) "
            "VALUES (?, 'AAPL', 10, 180, ?, ?)",
            (cursor.lastrowid, now, now),
        )


def _ensure_baseline_model(connection: sqlite3.Connection, now: str) -> None:
    exists = connection.execute("SELECT 1 FROM model_versions LIMIT 1").fetchone()
    if exists is None:
        connection.execute(
            "INSERT INTO model_versions (name, version, status, artifact_path, feature_schema_version, created_at) "
            "VALUES ('baseline', 'baseline-v1', 'active', 'sample/baseline-v1', 'p1-v1', ?)",
            (now,),
        )


def _ensure_demo_user(connection: sqlite3.Connection, now: str) -> None:
    """Seed the demo account on a fresh DB, or upgrade the legacy single demo user."""
    legacy = connection.execute(
        "SELECT id FROM users WHERE email IS NULL ORDER BY id LIMIT 1"
    ).fetchone()
    total_users = connection.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    if legacy is None and total_users > 0:
        return

    email, password = _credentials("DEMO", DEFAULT_DEMO_EMAIL, DEFAULT_DEMO_PASSWORD)
    if connection.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
        return

    if legacy is not None:
        user_id = legacy["id"]
        connection.execute(
            "UPDATE users SET email = ?, password_hash = ?, role = 'user', is_active = 1 WHERE id = ?",
            (email, hash_password(password), user_id),
        )
    else:
        cursor = connection.execute(
            "INSERT INTO users (display_name, email, password_hash, role, is_active, created_at) "
            "VALUES ('Demo User', ?, ?, 'user', 1, ?)",
            (email, hash_password(password), now),
        )
        user_id = cursor.lastrowid
    create_user_workspace(
        connection, user_id, now, portfolio_name="Demo Portfolio", seed_demo_holding=True
    )


def _ensure_admin_user(connection: sqlite3.Connection, now: str) -> None:
    """Guarantee at least one active administrator (also a lock-out recovery path)."""
    active_admin = connection.execute(
        "SELECT 1 FROM users WHERE role = 'admin' AND is_active = 1 LIMIT 1"
    ).fetchone()
    if active_admin:
        return

    email, password = _credentials("ADMIN", DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_PASSWORD)
    existing = connection.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
    if existing:
        connection.execute(
            "UPDATE users SET role = 'admin', is_active = 1 WHERE id = ?", (existing["id"],)
        )
        user_id = existing["id"]
    else:
        cursor = connection.execute(
            "INSERT INTO users (display_name, email, password_hash, role, is_active, created_at) "
            "VALUES ('FinPilot Admin', ?, ?, 'admin', 1, ?)",
            (email, hash_password(password), now),
        )
        user_id = cursor.lastrowid
    create_user_workspace(connection, user_id, now)
    logger.info("Administrator account ready: %s", email)


def initialize_database() -> None:
    with get_connection() as connection:
        connection.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        _migrate_users(connection)
        now = utc_now()
        retention_cutoff = (datetime.now(timezone.utc) - timedelta(days=90)).isoformat()
        connection.execute("DELETE FROM login_events WHERE created_at < ?", (retention_cutoff,))
        _ensure_baseline_model(connection, now)
        _ensure_demo_user(connection, now)
        _ensure_admin_user(connection, now)
        connection.execute("DELETE FROM auth_sessions WHERE expires_at < ?", (now,))
