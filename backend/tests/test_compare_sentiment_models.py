from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from ml.training.compare_sentiment_models import align_headlines, compare_models
from test_p1_mvp import make_ohlcv_frame


def fake_scorer(titles):
    return [
        {"positive": 0.8, "neutral": 0.1, "negative": 0.1}
        if "growth" in title else
        {"positive": 0.1, "neutral": 0.1, "negative": 0.8}
        for title in titles
    ]


def test_headlines_align_to_first_close_after_publication():
    dataset = pd.DataFrame({"ticker": ["AAPL", "AAPL"], "session": ["2026-07-06", "2026-07-07"]})
    headlines = pd.DataFrame([
        {"ticker": "AAPL", "title": "growth before close", "source": "test", "published_at": "2026-07-06T20:00:00Z"},
        {"ticker": "AAPL", "title": "decline after close", "source": "test", "published_at": "2026-07-06T20:00:01Z"},
        {"ticker": "AAPL", "title": "growth undated", "source": "test", "published_at": "2026-07-06T19:00:00"},
        {"ticker": "MSFT", "title": "growth wrong ticker", "source": "test", "published_at": "2026-07-06T19:00:00Z"},
    ])
    result = align_headlines(dataset, headlines, scorer=fake_scorer)
    assert result["sent_count"].tolist() == [1.0, 1.0]
    assert result["sent_positive"].tolist() == pytest.approx([0.8, 0.1])


def test_comparison_uses_identical_chronological_rows_and_rejects_sparse_news():
    prices = {
        "AAPL": make_ohlcv_frame(180, seed=11),
        "MSFT": make_ohlcv_frame(180, seed=22),
    }
    rows = []
    for ticker, frame in prices.items():
        for session in frame.index[70:175]:
            rows.append({
                "ticker": ticker, "title": f"growth {ticker} {session}", "source": "test",
                "published_at": f"{session}T12:00:00Z",
            })
    headlines = pd.DataFrame(rows)
    report = compare_models(prices, headlines, scorer=fake_scorer)
    assert report["samples_identical"] is True
    assert report["news_bearing_rows"] >= 100
    assert report["technical"]["test"]["rows"] == report["combined"]["test"]["rows"]
    assert report["splits"]["train"]["end"] < report["splits"]["validation"]["start"]
    assert report["splits"]["validation"]["end"] < report["splits"]["test"]["start"]
    with pytest.raises(ValueError, match="news-bearing"):
        compare_models(prices, headlines.head(1), scorer=fake_scorer)
