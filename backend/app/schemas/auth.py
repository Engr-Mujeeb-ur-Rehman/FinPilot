from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

Role = Literal["user", "admin"]


class RegisterRequest(BaseModel):
    full_name: str = Field(max_length=120)
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)


class UpdateProfileRequest(BaseModel):
    full_name: str = Field(max_length=120)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: str = Field(max_length=128)


class UserPublic(BaseModel):
    id: int
    email: str
    full_name: str
    role: Role
    is_active: bool
    created_at: str
    last_login_at: str | None = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_at: str
    user: UserPublic


class AdminUserSummary(UserPublic):
    portfolio_count: int
    holding_count: int
    prediction_count: int
    active_sessions: int


class AdminUserUpdate(BaseModel):
    role: Role | None = None
    is_active: bool | None = None


class AdminStats(BaseModel):
    total_users: int
    active_users: int
    disabled_users: int
    admin_users: int
    new_users_7d: int
    active_sessions: int
    total_portfolios: int
    total_holdings: int
    total_predictions: int
    generated_at: str

class LoginEvent(BaseModel):
    id: int
    user_id: int | None
    email: str
    outcome: Literal["success", "failed", "blocked", "disabled"]
    created_at: str
