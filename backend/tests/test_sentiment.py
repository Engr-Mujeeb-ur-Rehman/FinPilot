from __future__ import annotations

from datetime import datetime, timezone

import pytest
from pydantic import ValidationError

from app.schemas.models import SentimentProbabilities, SentimentSummary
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

    assert len(result) == 2
    assert {item.title for item in result} == {
        "Company beats estimates",
        "Published at cutoff",
    }
    assert datetime.fromisoformat("2026-07-06T16:00:00+00:00") in {
        item.published_at for item in result
    }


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


def test_sentiment_contract_validates_probabilities_and_unavailable_state():
    assert SentimentProbabilities(positive=0.2, neutral=0.3, negative=0.5)

    with pytest.raises(ValidationError):
        SentimentProbabilities(positive=0.2, neutral=0.3, negative=0.4)

    with pytest.raises(ValidationError):
        SentimentSummary(
            available=False,
            status="unavailable",
            reason="source_unavailable",
            label="Neutral",
            score=0.0,
            headline_count=0,
        )


def test_available_sentiment_requires_complete_timezone_aware_provenance():
    summary = SentimentSummary(
        available=True,
        status="available",
        reason=None,
        label="Bullish",
        score=0.4,
        headline_count=1,
        model="ProsusAI/finbert",
        model_revision="0bc2ac10dda6929bcb1f77ccc43c7ec5c424f031",
        as_of_session="2026-07-06",
        retrieved_at="2026-07-06T16:05:00Z",
        headlines=[
            {
                "provider_id": "story-1",
                "title": "Company reports growth",
                "source": "Example News",
                "url": "https://example.test/story-1",
                "ticker": "AAPL",
                "published_at": "2026-07-06T15:00:00Z",
                "label": "Bullish",
                "probabilities": {
                    "positive": 0.7,
                    "neutral": 0.2,
                    "negative": 0.1,
                },
            }
        ],
    )
    assert summary.available is True

    with pytest.raises(ValidationError):
        SentimentSummary(
            available=True,
            status="available",
            label="Bullish",
            score=0.4,
            headline_count=1,
            model="ProsusAI/finbert",
            model_revision="0bc2ac10dda6929bcb1f77ccc43c7ec5c424f031",
            as_of_session="2026-07-06",
            retrieved_at="2026-07-06T16:05:00Z",
            headlines=[
                {
                    "provider_id": "story-1",
                    "title": "Company reports growth",
                    "source": "Example News",
                    "url": "https://example.test/story-1",
                    "ticker": "AAPL",
                    "published_at": "2026-07-06T15:00:00",
                    "label": "Bullish",
                    "probabilities": {
                        "positive": 0.7,
                        "neutral": 0.2,
                        "negative": 0.1,
                    },
                }
            ],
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
        "status": "unavailable",
        "reason": "source_unavailable",
        "label": None,
        "score": None,
        "headline_count": 0,
        "model": None,
        "model_revision": None,
        "as_of_session": body["as_of_session"],
        "retrieved_at": None,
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
    sentiment = response.json()["sentiment"]
    assert sentiment["available"] is False
    assert sentiment["status"] == "unavailable"
    assert sentiment["reason"] == "service_unavailable"
    assert sentiment["as_of_session"] == response.json()["as_of_session"]
