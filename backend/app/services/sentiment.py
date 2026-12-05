"""Safe sentiment availability and dated-headline normalization."""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime, timezone
from html import unescape
import re

_TICKER_PATTERN = re.compile(r"^[A-Z]{1,5}$")
_MARKUP_PATTERN = re.compile(r"<[^>]*>")


@dataclass(frozen=True)
class NormalizedHeadline:
    provider_id: str | None
    title: str
    source: str
    url: str | None
    ticker: str
    published_at: datetime


class SentimentUnavailableError(Exception):
    """Raised when an optional sentiment source or classifier cannot be used."""


def unavailable_sentiment(
    reason: str = "source_unavailable",
    *,
    as_of_session: str | None = None,
) -> dict[str, object]:
    return {
        "available": False,
        "status": "unavailable",
        "reason": reason,
        "label": None,
        "score": None,
        "headline_count": 0,
        "model": None,
        "model_revision": None,
        "as_of_session": as_of_session,
        "retrieved_at": None,
        "headlines": [],
    }


def get_stock_sentiment(ticker: str, as_of_session: str) -> dict[str, object]:
    del ticker
    return unavailable_sentiment(as_of_session=as_of_session)


def _plain_text(value: object) -> str:
    if not isinstance(value, str):
        return ""
    return " ".join(unescape(_MARKUP_PATTERN.sub(" ", value)).split())


def _aware_datetime(value: object) -> datetime | None:
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        except ValueError:
            return None
    else:
        return None

    if parsed.tzinfo is None or parsed.utcoffset() is None:
        return None
    return parsed.astimezone(timezone.utc)


def normalize_headlines(
    headlines: Iterable[Mapping[str, object]],
    *,
    ticker: str,
    cutoff: datetime,
    max_headlines: int,
    max_title_chars: int,
) -> list[NormalizedHeadline]:
    symbol = ticker.strip().upper()
    if not _TICKER_PATTERN.fullmatch(symbol):
        raise ValueError("ticker must be a supported 1-5 letter symbol")
    if cutoff.tzinfo is None or cutoff.utcoffset() is None:
        raise ValueError("cutoff must include a timezone")
    if max_headlines < 1 or max_title_chars < 1:
        raise ValueError("headline and title bounds must be positive")

    cutoff_utc = cutoff.astimezone(timezone.utc)
    candidates: list[NormalizedHeadline] = []
    for headline in headlines:
        raw_ticker = headline.get("ticker")
        if not isinstance(raw_ticker, str) or raw_ticker.strip().upper() != symbol:
            continue

        title = _plain_text(headline.get("title"))[:max_title_chars].strip()
        source = _plain_text(headline.get("source"))
        published_at = _aware_datetime(headline.get("published_at"))
        if not title or not source or published_at is None or published_at > cutoff_utc:
            continue

        provider_id = _plain_text(headline.get("provider_id")) or None
        url = _plain_text(headline.get("url")) or None
        candidates.append(
            NormalizedHeadline(
                provider_id=provider_id,
                title=title,
                source=source,
                url=url,
                ticker=symbol,
                published_at=published_at,
            )
        )

    candidates.sort(
        key=lambda item: (
            -item.published_at.timestamp(),
            item.title.casefold(),
            item.source.casefold(),
            item.url or "",
            item.provider_id or "",
        )
    )

    normalized: list[NormalizedHeadline] = []
    seen: set[tuple[str, ...]] = set()
    for item in candidates:
        if item.provider_id:
            dedupe_key = ("id", item.provider_id)
        else:
            dedupe_key = (
                "content",
                item.title.casefold(),
                item.source.casefold(),
                item.published_at.isoformat(),
            )
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        normalized.append(item)
        if len(normalized) == max_headlines:
            break
    return normalized
