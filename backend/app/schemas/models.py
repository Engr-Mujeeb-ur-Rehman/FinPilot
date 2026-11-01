from __future__ import annotations

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    api_version: str
    mode: str


class PreferencesResponse(BaseModel):
    risk_level: str
    investment_horizon: str | None


class PreferencesUpdate(BaseModel):
    risk_level: str = Field(pattern="^(conservative|moderate|aggressive)$")
    investment_horizon: str | None = None


class Holding(BaseModel):
    ticker: str
    quantity: float
    average_cost: float


class PortfolioResponse(BaseModel):
    id: int
    name: str
    holdings: list[Holding]


class StockBar(BaseModel):
    session: str
    open: float
    high: float
    low: float
    close: float
    volume: int


class StockSummary(BaseModel):
    ticker: str
    currency: str
    source: str
    as_of_session: str
    last_completed_close: float
    retrieved_at: str
    data_status: str


class StockHistory(BaseModel):
    ticker: str
    currency: str
    source: str
    period: str
    retrieved_at: str
    bars: list[StockBar]
    data_status: str
