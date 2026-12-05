from __future__ import annotations

from datetime import datetime, timezone

import pytest

from app.services.sentiment import (
    SentimentUnavailableError,
    normalize_headlines,
)
from app.services.market_data import MarketHistoryResult
from test_p1_mvp import make_ohlcv_frame


@pytest.fixture()
def stub_market_data(monkeypatch):
    frame = make_ohlcv_frame(140, seed=11, start_price=190.0, vol=0.016)

    def fake_history(ticker: str, period: str = "1y", *, use_cache: bool = True):
        return MarketHistoryResult(
            ticker=ticker,
            frame=frame.copy(),
            source="yfinance",
            data_status="provider",
            retrieved_at="2026-10-16T21:00:00+00:00",
        )

    monkeypatch.setattr("app.api.routes.get_stock_history", fake_history)
    return frame


def test_normalize_headlines_filters_bad_and_non_point_in_time_records():
    cutoff = datetime.fromisoformat("2026-07-06T16:00:00+00:00")
    headlines = [
        {
            "provider_id": "valid",
            "title": " <b>Company</b> beats estimates ",
            "source": "Example News",
            "url": "https://example.test/1",
            "ticker": "aapl",
            "published_at": "2026-07-06T11:59:00-04:00",
        },
        {
            "provider_id": "equal",
            "title": "Published at cutoff",
            "source": "Example News",
            "ticker": "AAPL",
            "published_at": "2026-07-06T16:00:00Z",
        },
        {
            "provider_id": "future",
            "title": "Published after cutoff",
            "source": "Example News",
            "ticker": "AAPL",
            "published_at": "2026-07-06T16:00:01Z",
        },
        {
            "provider_id": "naive",
            "title": "Missing timezone",
            "source": "Example News",
            "ticker": "AAPL",
            "published_at": "2026-07-06T15:00:00",
        },
        {
            "provider_id": "wrong-ticker",
            "title": "Wrong company",
            "source": "Example News",
            "ticker": "MSFT",
            "published_at": "2026-07-06T15:00:00Z",
        },
        {
            "provider_id": "blank",
            "title": " <b> </b> ",
            "source": "Example News",
            "ticker": "AAPL",
            "published_at": "2026-07-06T15:00:00Z",
        },
    ]

    result = normalize_headlines(
        headlines,
        ticker="AAPL",
        cutoff=cutoff,
        max_headlines=20,
        max_title_chars=100,
    )

    assert len(result) == 1
    assert result[0].title == "Company beats estimates"
    assert result[0].published_at == datetime.fromisoformat("2026-07-06T15:59:00+00:00")


def test_normalize_headlines_deduplicates_and_enforces_bounds():
    cutoff = datetime(2026, 7, 6, 16, tzinfo=timezone.utc)
    headlines = [
        {
            "provider_id": "same",
            "title": "A long headline",
            "source": "Example News",
            "ticker": "AAPL",
            "published_at": "2026-07-06T15:00:00Z",
        },
        {
            "provider_id": "same",
            "title": "A long headline",
            "source": "Example News",
            "ticker": "AAPL",
            "published_at": "2026-07-06T15:00:00Z",
        },
        {
            "provider_id": "second",
            "title": "Second headline",
            "source": "Example News",
            "ticker": "AAPL",
            "published_at": "2026-07-06T14:00:00Z",
        },
    ]

    result = normalize_headlines(
        headlines,
        ticker="AAPL",
        cutoff=cutoff,
        max_headlines=1,
        max_title_chars=8,
    )

    assert len(result) == 1
    assert result[0].title == "A long h"


@pytest.mark.parametrize(
    ("cutoff", "max_headlines", "max_title_chars"),
    [
        (datetime(2026, 7, 6, 16), 1, 100),
        (datetime(2026, 7, 6, 16, tzinfo=timezone.utc), 0, 100),
        (datetime(2026, 7, 6, 16, tzinfo=timezone.utc), 1, 0),
    ],
)
def test_normalize_headlines_rejects_invalid_configuration(
    cutoff: datetime,
    max_headlines: int,
    max_title_chars: int,
):
    with pytest.raises(ValueError):
        normalize_headlines(
            [],
            ticker="AAPL",
            cutoff=cutoff,
            max_headlines=max_headlines,
            max_title_chars=max_title_chars,
        )


def test_stock_analysis_keeps_working_when_sentiment_is_unavailable(
    client,
    stub_market_data,
):
    response = client.get("/api/v1/stocks/AAPL/analysis")

    assert response.status_code == 200
    body = response.json()
    assert body["prediction"]["direction"] in ("UP", "DOWN")
    assert body["technical"]["sma_20"] is not None
    assert body["sentiment"] == {
        "available": False,
        "reason": "not_configured",
        "headlines": [],
    }


def test_stock_analysis_isolates_known_sentiment_unavailability(
    client,
    stub_market_data,
    monkeypatch,
):
    def unavailable(ticker: str, as_of_session: str):
        raise SentimentUnavailableError("controlled unavailable state")

    monkeypatch.setattr("app.api.routes.get_stock_sentiment", unavailable)
    response = client.get("/api/v1/stocks/AAPL/analysis")

    assert response.status_code == 200
    assert response.json()["sentiment"] == {
        "available": False,
        "reason": "service_unavailable",
        "headlines": [],
    }
