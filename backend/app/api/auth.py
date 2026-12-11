"""Authentication endpoints: register, login, logout, profile and password."""

from __future__ import annotations

import re
import sqlite3
import threading
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.api.deps import CurrentUser, api_error, get_current_user, user_public_from_row
from app.core.security import (
    burn_password_check,
    create_access_token,
    hash_password,
    verify_password,
)
from app.db.database import create_user_workspace, get_connection, utc_now
from app.schemas.auth import (
    AuthResponse,
    ChangePasswordRequest,
    LoginRequest,
    RegisterRequest,
    UpdateProfileRequest,
    UserPublic,
)

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")
PASSWORD_RULE_MESSAGE = "Password must be 8-128 characters and include at least one letter and one number."

# Simple in-memory brute-force protection (per email, per server process).
MAX_FAILED_LOGINS = 5
FAILED_LOGIN_WINDOW_SECONDS = 15 * 60
_failed_logins: dict[str, deque[float]] = defaultdict(deque)
_failed_lock = threading.Lock()


def reset_login_throttle() -> None:
    with _failed_lock:
        _failed_logins.clear()


def _recent_failures(email: str, now: float) -> deque[float]:
    attempts = _failed_logins[email]
    while attempts and now - attempts[0] > FAILED_LOGIN_WINDOW_SECONDS:
        attempts.popleft()
    return attempts


def _check_throttle(email: str) -> None:
    with _failed_lock:
        if len(_recent_failures(email, time.monotonic())) >= MAX_FAILED_LOGINS:
            raise api_error(
                429,
                "TOO_MANY_ATTEMPTS",
                "Too many failed sign-in attempts. Please wait 15 minutes and try again.",
            )


def _record_failure(email: str) -> None:
    with _failed_lock:
        now = time.monotonic()
        _recent_failures(email, now).append(now)


def _clear_failures(email: str) -> None:
    with _failed_lock:
        _failed_logins.pop(email, None)


def normalize_email(raw: str) -> str:
    email = raw.strip().lower()
    if not EMAIL_PATTERN.fullmatch(email):
        raise api_error(400, "INVALID_EMAIL", "Enter a valid email address.")
    return email


def validate_full_name(raw: str) -> str:
    name = " ".join(raw.split())
    if not 2 <= len(name) <= 80:
        raise api_error(400, "INVALID_NAME", "Name must be between 2 and 80 characters.")
    return name


def validate_password(password: str) -> None:
    if (
        not 8 <= len(password) <= 128
        or not re.search(r"[A-Za-z]", password)
        or not re.search(r"\d", password)
    ):
        raise api_error(400, "WEAK_PASSWORD", PASSWORD_RULE_MESSAGE)


def _fetch_user(connection: sqlite3.Connection, user_id: int) -> sqlite3.Row:
    return connection.execute(
        "SELECT id, email, display_name, role, is_active, created_at, last_login_at FROM users WHERE id = ?",
        (user_id,),
    ).fetchone()


def issue_session(connection: sqlite3.Connection, user: sqlite3.Row) -> AuthResponse:
    token, jti, expires_at = create_access_token(user["id"], user["role"])
    connection.execute(
        "INSERT INTO auth_sessions (jti, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (jti, user["id"], utc_now(), expires_at.isoformat()),
    )
    return AuthResponse(
        access_token=token,
        expires_at=expires_at.isoformat(),
        user=user_public_from_row(user),
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest) -> AuthResponse:
    full_name = validate_full_name(payload.full_name)
    email = normalize_email(payload.email)
    validate_password(payload.password)
    password_hash = hash_password(payload.password)
    now = utc_now()

    with get_connection() as connection:
        if connection.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            raise api_error(409, "EMAIL_TAKEN", "An account with this email already exists.")
        try:
            cursor = connection.execute(
                "INSERT INTO users (display_name, email, password_hash, role, is_active, created_at, last_login_at) "
                "VALUES (?, ?, ?, 'user', 1, ?, ?)",
                (full_name, email, password_hash, now, now),
            )
        except sqlite3.IntegrityError:
            raise api_error(409, "EMAIL_TAKEN", "An account with this email already exists.")
        user_id = cursor.lastrowid
        create_user_workspace(connection, user_id, now)
        return issue_session(connection, _fetch_user(connection, user_id))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest) -> AuthResponse:
    email = payload.email.strip().lower()
    try:
        _check_throttle(email)
    except HTTPException:
        with get_connection() as connection:
            connection.execute("INSERT INTO login_events (email, outcome, created_at) VALUES (?, 'blocked', ?)", (email, utc_now()))
        raise

    with get_connection() as connection:
        user = connection.execute(
            "SELECT id, email, password_hash, display_name, role, is_active, created_at, last_login_at "
            "FROM users WHERE email = ?",
            (email,),
        ).fetchone()

        if user is None:
            burn_password_check(payload.password)
            valid = False
        else:
            valid = verify_password(payload.password, user["password_hash"])

        if not valid:
            connection.execute("INSERT INTO login_events (user_id, email, outcome, created_at) VALUES (?, ?, 'failed', ?)", (user["id"] if user else None, email, utc_now()))
            connection.commit()
            _record_failure(email)
            raise api_error(401, "INVALID_CREDENTIALS", "Incorrect email or password.")
        if not user["is_active"]:
            connection.execute("INSERT INTO login_events (user_id, email, outcome, created_at) VALUES (?, ?, 'disabled', ?)", (user["id"], email, utc_now()))
            connection.commit()
            raise api_error(403, "ACCOUNT_DISABLED", "This account has been disabled by an administrator.")

        _clear_failures(email)
        now = utc_now()
        connection.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (now, user["id"]))
        connection.execute("INSERT INTO login_events (user_id, email, outcome, created_at) VALUES (?, ?, 'success', ?)", (user["id"], email, now))
        connection.execute("DELETE FROM auth_sessions WHERE expires_at < ?", (now,))
        return issue_session(connection, _fetch_user(connection, user["id"]))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(user: CurrentUser = Depends(get_current_user)) -> Response:
    with get_connection() as connection:
        connection.execute(
            "UPDATE auth_sessions SET revoked_at = ? WHERE jti = ? AND revoked_at IS NULL",
            (utc_now(), user.session_id),
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=UserPublic)
def read_me(user: CurrentUser = Depends(get_current_user)) -> UserPublic:
    return user.to_public()


@router.patch("/me", response_model=UserPublic)
def update_me(payload: UpdateProfileRequest, user: CurrentUser = Depends(get_current_user)) -> UserPublic:
    full_name = validate_full_name(payload.full_name)
    with get_connection() as connection:
        connection.execute("UPDATE users SET display_name = ? WHERE id = ?", (full_name, user.id))
        return user_public_from_row(_fetch_user(connection, user.id))


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    payload: ChangePasswordRequest, user: CurrentUser = Depends(get_current_user)
) -> Response:
    with get_connection() as connection:
        row = connection.execute("SELECT password_hash FROM users WHERE id = ?", (user.id,)).fetchone()
        if row is None or not verify_password(payload.current_password, row["password_hash"]):
            raise api_error(400, "INVALID_CURRENT_PASSWORD", "Your current password is incorrect.")
        validate_password(payload.new_password)
        if payload.new_password == payload.current_password:
            raise api_error(400, "PASSWORD_UNCHANGED", "Choose a password different from your current one.")
        connection.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (hash_password(payload.new_password), user.id),
        )
        # Sign out every other device; keep the session that made the change.
        connection.execute(
            "UPDATE auth_sessions SET revoked_at = ? WHERE user_id = ? AND jti != ? AND revoked_at IS NULL",
            (utc_now(), user.id, user.session_id),
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
