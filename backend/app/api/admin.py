"""Administrator endpoints: platform stats and user management."""

from __future__ import annotations

import sqlite3
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query, Response, status

from app.api.deps import CurrentUser, api_error, require_admin
from app.db.database import get_connection, utc_now
from app.schemas.auth import AdminStats, AdminUserSummary, AdminUserUpdate, LoginEvent

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])

USER_SUMMARY_SQL = """
SELECT
    u.id, u.email, u.display_name, u.role, u.is_active, u.created_at, u.last_login_at,
    (SELECT COUNT(*) FROM portfolios p WHERE p.user_id = u.id) AS portfolio_count,
    (SELECT COUNT(*) FROM portfolio_holdings h
        JOIN portfolios p ON p.id = h.portfolio_id WHERE p.user_id = u.id) AS holding_count,
    (SELECT COUNT(*) FROM predictions pr WHERE pr.user_id = u.id) AS prediction_count,
    (SELECT COUNT(*) FROM auth_sessions s
        WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > :now) AS active_sessions
FROM users u
WHERE u.email IS NOT NULL
"""


def _summary_from_row(row: sqlite3.Row) -> AdminUserSummary:
    return AdminUserSummary(
        id=row["id"],
        email=row["email"],
        full_name=row["display_name"],
        role=row["role"],
        is_active=bool(row["is_active"]),
        created_at=row["created_at"],
        last_login_at=row["last_login_at"],
        portfolio_count=row["portfolio_count"],
        holding_count=row["holding_count"],
        prediction_count=row["prediction_count"],
        active_sessions=row["active_sessions"],
    )


def _load_summary(connection: sqlite3.Connection, user_id: int) -> AdminUserSummary:
    row = connection.execute(
        USER_SUMMARY_SQL + " AND u.id = :user_id", {"now": utc_now(), "user_id": user_id}
    ).fetchone()
    if row is None:
        raise api_error(404, "USER_NOT_FOUND", "User not found.")
    return _summary_from_row(row)


def _other_active_admins(connection: sqlite3.Connection, user_id: int) -> int:
    return connection.execute(
        "SELECT COUNT(*) FROM users WHERE role = 'admin' AND is_active = 1 AND id != ?",
        (user_id,),
    ).fetchone()[0]


def _revoke_sessions(connection: sqlite3.Connection, user_id: int) -> None:
    connection.execute(
        "UPDATE auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
        (utc_now(), user_id),
    )


@router.get("/stats", response_model=AdminStats)
def admin_stats(_admin: CurrentUser = Depends(require_admin)) -> AdminStats:
    now = utc_now()
    week_ago = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    with get_connection() as connection:
        users = connection.execute(
            """
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(is_active = 1), 0) AS active,
                COALESCE(SUM(is_active = 0), 0) AS disabled,
                COALESCE(SUM(role = 'admin'), 0) AS admins,
                COALESCE(SUM(created_at >= ?), 0) AS recent
            FROM users WHERE email IS NOT NULL
            """,
            (week_ago,),
        ).fetchone()

        def count(sql: str, params: tuple = ()) -> int:
            return connection.execute(sql, params).fetchone()[0]

        return AdminStats(
            total_users=users["total"],
            active_users=users["active"],
            disabled_users=users["disabled"],
            admin_users=users["admins"],
            new_users_7d=users["recent"],
            active_sessions=count(
                "SELECT COUNT(*) FROM auth_sessions WHERE revoked_at IS NULL AND expires_at > ?", (now,)
            ),
            total_portfolios=count("SELECT COUNT(*) FROM portfolios"),
            total_holdings=count("SELECT COUNT(*) FROM portfolio_holdings"),
            total_predictions=count("SELECT COUNT(*) FROM predictions"),
            generated_at=now,
        )


@router.get("/users", response_model=list[AdminUserSummary])
def list_users(
    search: str | None = Query(default=None, max_length=120),
    role: str | None = Query(default=None, pattern="^(user|admin)$"),
    status_filter: str | None = Query(default=None, alias="status", pattern="^(active|disabled)$"),
    _admin: CurrentUser = Depends(require_admin),
) -> list[AdminUserSummary]:
    sql = USER_SUMMARY_SQL
    params: dict[str, object] = {"now": utc_now()}
    if search and search.strip():
        sql += " AND (LOWER(u.email) LIKE :q OR LOWER(u.display_name) LIKE :q)"
        params["q"] = f"%{search.strip().lower()}%"
    if role:
        sql += " AND u.role = :role"
        params["role"] = role
    if status_filter:
        sql += " AND u.is_active = :active"
        params["active"] = 1 if status_filter == "active" else 0
    sql += " ORDER BY u.created_at DESC, u.id DESC"
    with get_connection() as connection:
        return [_summary_from_row(row) for row in connection.execute(sql, params).fetchall()]


@router.get("/users/{user_id}", response_model=AdminUserSummary)
def get_user(user_id: int, _admin: CurrentUser = Depends(require_admin)) -> AdminUserSummary:
    with get_connection() as connection:
        return _load_summary(connection, user_id)


@router.patch("/users/{user_id}", response_model=AdminUserSummary)
def update_user(
    user_id: int,
    payload: AdminUserUpdate,
    admin: CurrentUser = Depends(require_admin),
) -> AdminUserSummary:
    with get_connection() as connection:
        target = connection.execute(
            "SELECT id, role, is_active FROM users WHERE id = ? AND email IS NOT NULL", (user_id,)
        ).fetchone()
        if target is None:
            raise api_error(404, "USER_NOT_FOUND", "User not found.")

        next_role = payload.role or target["role"]
        next_active = target["is_active"] if payload.is_active is None else int(payload.is_active)
        loses_admin = (
            target["role"] == "admin"
            and target["is_active"]
            and (next_role != "admin" or not next_active)
        )

        if user_id == admin.id and loses_admin:
            raise api_error(
                400, "CANNOT_MODIFY_SELF", "You cannot remove your own admin role or disable your own account."
            )
        if loses_admin and _other_active_admins(connection, user_id) == 0:
            raise api_error(400, "LAST_ADMIN", "At least one active administrator must remain.")

        connection.execute(
            "UPDATE users SET role = ?, is_active = ? WHERE id = ?", (next_role, next_active, user_id)
        )
        if not next_active:
            _revoke_sessions(connection, user_id)
        return _load_summary(connection, user_id)


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: int, admin: CurrentUser = Depends(require_admin)) -> Response:
    if user_id == admin.id:
        raise api_error(400, "CANNOT_MODIFY_SELF", "You cannot delete your own account.")
    with get_connection() as connection:
        target = connection.execute(
            "SELECT id, role, is_active FROM users WHERE id = ? AND email IS NOT NULL", (user_id,)
        ).fetchone()
        if target is None:
            raise api_error(404, "USER_NOT_FOUND", "User not found.")
        if target["role"] == "admin" and target["is_active"] and _other_active_admins(connection, user_id) == 0:
            raise api_error(400, "LAST_ADMIN", "At least one active administrator must remain.")
        connection.execute("DELETE FROM users WHERE id = ?", (user_id,))
    return Response(status_code=status.HTTP_204_NO_CONTENT)

@router.get("/login-events", response_model=list[LoginEvent])
def list_login_events(
    limit: int = Query(default=100, ge=1, le=200),
    _admin: CurrentUser = Depends(require_admin),
) -> list[LoginEvent]:
    with get_connection() as connection:
        rows = connection.execute(
            "SELECT id, user_id, email, outcome, created_at FROM login_events ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [LoginEvent(**dict(row)) for row in rows]
