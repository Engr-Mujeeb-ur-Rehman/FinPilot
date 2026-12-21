"""On-demand Yahoo Finance headlines for personal-use stock previews."""

from collections import OrderedDict
from datetime import datetime, timezone
import re
import threading
import time
from urllib.parse import urlsplit

from app.services.news_provider import LocalNewsUnavailable

_TTL = 300
_cache = OrderedDict()
_lock = threading.Lock()
_pending = set()


def _download(ticker: str) -> list[dict]:
    # Search.cache_get can retain a result indefinitely. Let our TTL own freshness.
    from yfinance.data import YfData

    data = YfData().get_raw_json(
        "https://query2.finance.yahoo.com/v1/finance/search",
        params={"q": ticker, "quotesCount": 3, "newsCount": 40,
                "enableFuzzyQuery": False, "newsQueryId": "news_cie_vespa"},
        timeout=6,
    )
    return _parse(ticker, data)


def _parse(ticker: str, data: dict) -> list[dict]:
    name = next((q.get("shortname") for q in data.get("quotes", [])
                 if isinstance(q, dict) and q.get("symbol") == ticker), None)
    brand = str(name or "").split(" ")[0].strip(".,")
    terms = [ticker] if len(ticker) > 2 else []
    if len(brand) >= 4 and brand.lower() not in {"the", "first", "bank", "global", "united", "american"}:
        terms.append(brand)
    rows = []
    seen = set()
    for item in data["news"][:40]:
        if not isinstance(item, dict) or item.get("type") != "STORY":
            continue
        symbols = item.get("relatedTickers")
        if not isinstance(symbols, list) or ticker not in symbols:
            continue
        try:
            title = " ".join(item["title"].split())
            source = item["publisher"].strip()
            uid = item["uuid"].strip()
            url = item["link"]
            parsed = urlsplit(url)
            published = datetime.fromtimestamp(item["providerPublishTime"], timezone.utc)
        except (ValueError, OSError, OverflowError, TypeError, KeyError, AttributeError):
            continue
        if not (title and uid and source and parsed.scheme == "https" and parsed.hostname
                and not parsed.username and not parsed.password):
            continue
        # Avoid applying the tone of an unrelated company in a broad market roundup.
        if len(symbols) > 1 and not any(re.search(r"\b" + re.escape(t) + r"\b", title, re.I) for t in terms):
            continue
        if title.casefold() in seen:
            continue
        seen.add(title.casefold())
        rows.append(dict(ticker=ticker, title=title, source=source, provider_id="yahoo:" + uid,
                         url=url, published_at=published))
    return rows


def fetch_news(ticker: str) -> tuple[list[dict], datetime]:
    """Bound concurrent lookups and briefly cache failures to avoid retry storms."""
    if not re.fullmatch("[A-Z]{1,5}", ticker):
        raise ValueError("Invalid ticker")
    with _lock:
        cached = _cache.get(ticker)
        if cached and time.monotonic() < cached[0]:
            if cached[1] is None:
                raise LocalNewsUnavailable("source_unavailable")
            return cached[1], cached[2]
        if ticker in _pending or len(_pending) >= 4:
            raise LocalNewsUnavailable("source_unavailable")
        _pending.add(ticker)
    rows = None
    try:
        rows = _download(ticker)
    except Exception as exc:
        # yfinance raises provider-specific network, JSON and rate-limit errors.
        raise LocalNewsUnavailable("source_unavailable") from exc
    finally:
        fetched = datetime.now(timezone.utc)
        with _lock:
            _pending.discard(ticker)
            _cache[ticker] = (time.monotonic() + (_TTL if rows else 30), rows, fetched)
            _cache.move_to_end(ticker)
            if len(_cache) > 128:
                _cache.popitem(last=False)
    return rows, fetched
