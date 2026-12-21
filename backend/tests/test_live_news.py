from datetime import datetime, timedelta, timezone

import pytest

from app.services import live_news, sentiment
from app.services.news_provider import LocalNewsUnavailable


def story(**changes):
    item = dict(type="STORY", relatedTickers=["F"], title="Ford reports earnings", uuid="a",
                publisher="Publisher", link="https://example.org/story", providerPublishTime=1700000000)
    return {**item, **changes}


def test_filter_company_tags_links_and_duplicates():
    items = [story(), story(uuid="b"), story(relatedTickers=["GM"], title="Other company"),
             story(link="javascript:alert(1)", title="Unsafe"),
             story(providerPublishTime="unknown", title="Bad time"),
             story(relatedTickers=["GM", "F"], title="GM reports weaker demand"),
             story(relatedTickers=["GM", "F"], title="Ford and GM report sales", uuid="c")]
    data = {"quotes": [{"symbol": "F", "shortname": "Ford Motor"}], "news": items}
    rows = live_news._parse("F", data)
    assert [r["provider_id"] for r in rows] == ["yahoo:a", "yahoo:c"]
    assert rows[0]["published_at"].tzinfo == timezone.utc
    assert rows[0]["source"] == "Publisher"


def test_cache_expires_and_does_not_mix_tickers(monkeypatch):
    clock = [100]
    calls = []
    monkeypatch.setattr(live_news, "_cache", live_news.OrderedDict())
    monkeypatch.setattr(live_news.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(live_news, "_download", lambda symbol: calls.append(symbol) or [{"ticker": symbol}])
    for symbol in ("F", "AAPL", "F"):
        assert live_news.fetch_news(symbol)[0][0]["ticker"] == symbol
    assert calls == ["F", "AAPL"]
    clock[0] += 301
    live_news.fetch_news("F")
    assert calls == ["F", "AAPL", "F"]
    with pytest.raises(ValueError):
        live_news.fetch_news("F&")


def test_outage_is_bounded(monkeypatch):
    calls = []

    def fail(symbol):
        calls.append(symbol)
        raise TimeoutError()

    monkeypatch.setattr(live_news, "_cache", live_news.OrderedDict())
    monkeypatch.setattr(live_news, "_download", fail)
    for _ in range(2):
        with pytest.raises(LocalNewsUnavailable):
            live_news.fetch_news("MSFT")
    assert calls == ["MSFT"]


def test_live_preview_filters_future_and_stale_news(monkeypatch):
    now = datetime.now(timezone.utc)
    rows = [dict(ticker="F", source="Publisher", title=str(day),
                 published_at=now + timedelta(days=day)) for day in [-8, 0, 1]]
    monkeypatch.delenv("FINPILOT_LIVE_NEWS")
    monkeypatch.setattr(sentiment, "fetch_news", lambda ticker: (rows, now))
    monkeypatch.setattr(sentiment, "classify_finbert", lambda texts: [
        dict(positive=0.1, negative=0.8, neutral=0.1) for _ in texts])
    result = sentiment.get_stock_sentiment("F", "2026-07-06", live=True)
    assert [r["title"] for r in result["headlines"]] == ["0"]
    assert result["score"] == -0.7
    assert result["retrieved_at"] == now
    assert not sentiment.get_stock_sentiment("F", "2026-07-06")["available"]
    monkeypatch.setenv("FINPILOT_LIVE_NEWS", "0")
    assert not sentiment.get_stock_sentiment("F", "2026-07-06", live=True)["available"]


def test_preview_is_live_but_prediction_is_point_in_time(client, monkeypatch):
    from app.api import routes
    from app.services.market_data import MarketHistoryResult
    from test_p1_mvp import make_ohlcv_frame

    frame = make_ohlcv_frame()
    now = datetime.now(timezone.utc)
    calls = []

    def fetch(symbol):
        calls.append(symbol)
        return [dict(ticker=symbol, title="Earnings", source="Publisher", published_at=now,
                     provider_id="yahoo:1", url="https://example.org/story")], now

    monkeypatch.delenv("FINPILOT_LIVE_NEWS")
    monkeypatch.setattr(routes, "get_stock_history", lambda ticker, period: MarketHistoryResult(
        ticker=ticker, source="yfinance", frame=frame.copy(), data_status="provider",
        retrieved_at=now.isoformat()))
    monkeypatch.setattr(sentiment, "fetch_news", fetch)
    monkeypatch.setattr(sentiment, "classify_finbert", lambda texts: [
        dict(positive=0.1, negative=0.8, neutral=0.1)])
    live = client.get("/api/v1/stocks/F/analysis").json()
    assert live["sentiment"]["score"] == -0.7
    assert live["sentiment"]["headlines"][0]["provider_id"] == "yahoo:1"
    assert live["historical_loss_fractions"]
    prediction = client.get("/api/v1/predictions/F").json()
    assert prediction["sentiment"]["available"] is False
    assert calls == ["F"]
