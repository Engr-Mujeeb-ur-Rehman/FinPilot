"""Shared FastAPI dependencies: current-user resolution and admin guard."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import decode_access_token
from app.db.database import get_connection, utc_now
from app.schemas.auth import UserPublic

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class CurrentUser:
    id: int
    email: str
    full_name: str
    role: str
    is_active: bool
    created_at: str
    last_login_at: str | None
    session_id: str

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"

    def to_public(self) -> UserPublic:
        return UserPublic(
            id=self.id,
            email=self.email,
            full_name=self.full_name,
            role=self.role,  # type: ignore[arg-type]
            is_active=self.is_active,
            created_at=self.created_at,
            last_login_at=self.last_login_at,
        )


def api_error(status_code: int, code: str, message: str) -> HTTPException:
    headers = {"WWW-Authenticate": "Bearer"} if status_code == status.HTTP_401_UNAUTHORIZED else None
    return HTTPException(status_code=status_code, detail={"code": code, "message": message}, headers=headers)


def user_public_from_row(row: sqlite3.Row) -> UserPublic:
    return UserPublic(
        id=row["id"],
        email=row["email"],
        full_name=row["display_name"],
        role=row["role"],
        is_active=bool(row["is_active"]),
        created_at=row["created_at"],
        last_login_at=row["last_login_at"],
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> CurrentUser:
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise api_error(401, "AUTH_REQUIRED", "Sign in to continue.")

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload["sub"])
        session_id = str(payload["jti"])
    except jwt.ExpiredSignatureError:
        raise api_error(401, "TOKEN_EXPIRED", "Your session has expired. Please sign in again.")
    except (jwt.PyJWTError, KeyError, ValueError, TypeError):
        raise api_error(401, "INVALID_TOKEN", "Your session is invalid. Please sign in again.")

    with get_connection() as connection:
        row = connection.execute(
            """
            SELECT u.id, u.email, u.display_name, u.role, u.is_active, u.created_at,
                   u.last_login_at, s.revoked_at, s.expires_at
            FROM auth_sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.jti = ? AND u.id = ?
            """,
            (session_id, user_id),
        ).fetchone()

    if row is None or row["revoked_at"] is not None or row["expires_at"] < utc_now():
        raise api_error(401, "SESSION_REVOKED", "Your session has ended. Please sign in again.")
    if not row["is_active"]:
        raise api_error(403, "ACCOUNT_DISABLED", "This account has been disabled by an administrator.")

    return CurrentUser(
        id=row["id"],
        email=row["email"],
        full_name=row["display_name"],
        role=row["role"],
        is_active=bool(row["is_active"]),
        created_at=row["created_at"],
        last_login_at=row["last_login_at"],
        session_id=session_id,
    )


def require_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if not user.is_admin:
        raise api_error(403, "ADMIN_REQUIRED", "Administrator access is required.")
    return user
