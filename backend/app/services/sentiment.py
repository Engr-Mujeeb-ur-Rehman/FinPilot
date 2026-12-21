"""Safe sentiment availability and dated-headline normalization."""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from html import unescape
import hashlib
import math
import os
from pathlib import Path
import re
import threading
import time

from app.services import sentfin
from app.services.live_news import fetch_news
from app.services.news_provider import LocalNewsUnavailable, load_local_headlines, local_news_configured

_TICKER_PATTERN = re.compile(r"^[A-Z]{1,5}$")
_MARKUP_PATTERN = re.compile(r"<[^>]*>")
FINBERT_REVISION = "0bc2ac10dda6929bcb1f77ccc43c7ec5c424f031"
FINBERT_NAME = "ProsusAI/finbert"
# Read once at startup so the cache, model and response always agree.
_SENTIMENT_MODEL = os.environ.get("FINPILOT_SENTIMENT_MODEL", "finbert").strip().lower()
_USE_SENTFIN = _SENTIMENT_MODEL == sentfin.VERSION
_MODEL_NAME = f"FinPilot/{sentfin.VERSION}" if _USE_SENTFIN else FINBERT_NAME
_MODEL_REVISION = sentfin.HEAD_SHA256 if _USE_SENTFIN else FINBERT_REVISION
MODEL_DIR = Path(__file__).resolve().parents[3] / "ml" / "artifacts" / "finbert"
INFERENCE_CACHE_TTL = 300.0
_model_lock = threading.Lock()
_model_bundle: tuple[object, object] | None = None
_inference_cache: dict[str, tuple[float, dict[str, float]]] = {}
_cache_lock = threading.Lock()
# A cold CPU model can take longer to load than the entire mobile request.
# Keep one inference running and at most one waiting, even during repeated refreshes.
_classifier = ThreadPoolExecutor(max_workers=1, thread_name_prefix="finpilot-sentiment")
_classifier_slots = threading.BoundedSemaphore(2)
# Bound cold CPU inference independently of market data and chart requests.
_CLASSIFICATION_TIMEOUT = 20.0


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


def get_stock_sentiment(ticker: str, as_of_session: str, *, live: bool = False) -> dict[str, object]:
    fetched = None
    try:
        if local_news_configured():
            cutoff = nyse_close_utc(as_of_session)
            records = load_local_headlines(ticker)
        elif live and os.getenv("FINPILOT_LIVE_NEWS", "1").strip().lower() in {"1", "true", "yes"}:
            records, fetched = fetch_news(ticker)
            cutoff = datetime.now(timezone.utc)
        else:
            return unavailable_sentiment("source_unavailable", as_of_session=as_of_session)
    except (LocalNewsUnavailable, ValueError) as exc:
        reason = str(exc) if str(exc) in {"not_configured", "source_unavailable"} else "source_unavailable"
        return unavailable_sentiment(reason, as_of_session=as_of_session)
    headlines = normalize_headlines(
        records, ticker=ticker, cutoff=cutoff, max_headlines=20, max_title_chars=512,
        earliest=cutoff - timedelta(days=7),
    )
    if not headlines:
        return unavailable_sentiment("no_valid_headlines", as_of_session=as_of_session)
    if not _classifier_slots.acquire(blocking=False):
        return unavailable_sentiment("service_unavailable", as_of_session=as_of_session)
    try:
        pending = _classifier.submit(classify_finbert, [item.title for item in headlines])
    except RuntimeError:
        _classifier_slots.release()
        return unavailable_sentiment("service_unavailable", as_of_session=as_of_session)
    pending.add_done_callback(lambda _: _classifier_slots.release())
    try:
        probabilities = pending.result(timeout=_CLASSIFICATION_TIMEOUT)
    except TimeoutError:
        # A running inference can still populate the cache for the next refresh.
        pending.cancel()
        return unavailable_sentiment("service_unavailable", as_of_session=as_of_session)
    except SentimentUnavailableError:
        return unavailable_sentiment("model_unavailable", as_of_session=as_of_session)
    if len(probabilities) != len(headlines):
        return unavailable_sentiment("model_unavailable", as_of_session=as_of_session)
    try:
        validated = [_validate_probabilities(row) for row in probabilities]
    except ValueError:
        return unavailable_sentiment("model_unavailable", as_of_session=as_of_session)
    means = {label: sum(row[label] for row in validated) / len(validated) for label in ("positive", "neutral", "negative")}
    aggregate_label = _sentiment_label(means)
    items = [
        {
            "provider_id": item.provider_id,
            "title": item.title,
            "source": item.source,
            "url": item.url,
            "ticker": item.ticker,
            "published_at": item.published_at,
            "label": _sentiment_label(row),
            "probabilities": row,
        }
        for item, row in zip(headlines, validated)
    ]
    return {
        "available": True,
        "status": "available",
        "reason": None,
        "label": aggregate_label,
        "score": round(means["positive"] - means["negative"], 4),
        "headline_count": len(items),
        "model": _MODEL_NAME,
        "model_revision": _MODEL_REVISION,
        "as_of_session": as_of_session,
        "retrieved_at": fetched or datetime.now(timezone.utc),
        "headlines": items,
    }


def nyse_close_utc(as_of_session: str) -> datetime:
    """Use the exchange schedule, including holiday and early-close exceptions."""
    try:
        import pandas_market_calendars as calendars

        schedule = calendars.get_calendar("NYSE").schedule(
            start_date=as_of_session, end_date=as_of_session
        )
    except (ImportError, ValueError) as exc:
        raise ValueError("source_unavailable") from exc
    if len(schedule) != 1:
        raise ValueError("source_unavailable")
    return schedule.iloc[0]["market_close"].to_pydatetime().astimezone(timezone.utc)


def _validate_probabilities(row: dict[str, float]) -> dict[str, float]:
    if set(row) != {"positive", "neutral", "negative"}:
        raise ValueError("Missing sentiment class")
    validated = {label: float(value) for label, value in row.items()}
    if any(not math.isfinite(value) or value < 0 or value > 1 for value in validated.values()):
        raise ValueError("Invalid sentiment probability")
    if abs(sum(validated.values()) - 1.0) > 0.001:
        raise ValueError("Sentiment probabilities must sum to one")
    return validated


def _sentiment_label(probabilities: dict[str, float]) -> str:
    maximum = max(probabilities.values())
    winners = [label for label, value in probabilities.items() if abs(value - maximum) < 1e-9]
    selected = winners[0] if len(winners) == 1 else "neutral"
    return {"positive": "Bullish", "neutral": "Neutral", "negative": "Bearish"}[selected]


def _load_finbert() -> tuple[object, object]:
    global _model_bundle
    if _SENTIMENT_MODEL not in ("finbert", sentfin.VERSION):
        raise SentimentUnavailableError("Invalid FINPILOT_SENTIMENT_MODEL")
    engine = os.getenv("FINPILOT_FINBERT_ENGINE", "numpy").strip().lower()
    if engine not in {"numpy", "torch"}:
        raise SentimentUnavailableError("Invalid FinBERT engine")
    with _model_lock:
        if _model_bundle is not None:
            return _model_bundle
        directory = Path(os.environ.get("FINPILOT_FINBERT_DIR", str(MODEL_DIR)))
        marker = directory / "FINPILOT_REVISION"
        try:
            if not marker.is_file() or marker.read_text(encoding="utf-8").strip() != FINBERT_REVISION:
                raise SentimentUnavailableError("Approved local FinBERT revision is missing")
        except OSError as exc:
            raise SentimentUnavailableError("Approved local FinBERT revision is missing") from exc
        try:
            if not _USE_SENTFIN and engine == "numpy":
                from app.services.finbert_cpu import FinBertCPU

                _model_bundle = (None, FinBertCPU(directory))
                return _model_bundle
            from transformers import AutoModelForSequenceClassification, AutoTokenizer

            tokenizer = AutoTokenizer.from_pretrained(str(directory), local_files_only=True)
            model = AutoModelForSequenceClassification.from_pretrained(
                str(directory), local_files_only=True
            ).to("cpu")
            model.eval()
            if _USE_SENTFIN:
                model = sentfin.SentfinClassifier(model, FINBERT_REVISION)
        except (ImportError, OSError, ValueError, RuntimeError, KeyError) as exc:
            raise SentimentUnavailableError("Local FinBERT model is unavailable") from exc
        _model_bundle = (tokenizer, model)
        return _model_bundle


def classify_finbert(texts: list[str]) -> list[dict[str, float]]:
    """Run approved local CPU weights; cache probabilities by text hash and revision."""
    if not texts or len(texts) > 20:
        raise SentimentUnavailableError("Invalid headline batch")
    tokenizer, model = _load_finbert()
    now = time.monotonic()
    results: list[dict[str, float] | None] = [None] * len(texts)
    missing: list[tuple[int, str, str]] = []
    with _cache_lock:
        for index, text in enumerate(texts):
            key = hashlib.sha256((_MODEL_REVISION + "\0" + " ".join(text.split())).encode("utf-8")).hexdigest()
            cached = _inference_cache.get(key)
            if cached and cached[0] > now:
                results[index] = cached[1].copy()
            else:
                missing.append((index, key, text))
    if missing:
        try:
            texts_to_score = [text for _, _, text in missing]
            if tokenizer is None:
                probabilities = model.predict(texts_to_score)
            else:
                import torch

                labels = {int(i): str(label).lower() for i, label in model.config.id2label.items()}
                probabilities = []
                with torch.inference_mode():
                    for start in range(0, len(texts_to_score), 4):
                        encoded = tokenizer(
                            texts_to_score[start:start + 4], return_tensors="pt", padding=True,
                            truncation=True, max_length=512,
                        )
                        scores = torch.softmax(model(**encoded).logits, dim=-1).cpu().tolist()
                        probabilities.extend({labels[i]: score for i, score in enumerate(row)} for row in scores)
            for (index, key, _), raw in zip(missing, probabilities):
                row = _validate_probabilities(raw)
                results[index] = row
                with _cache_lock:
                    if len(_inference_cache) >= 512:
                        _inference_cache.clear()
                    _inference_cache[key] = (now + INFERENCE_CACHE_TTL, row.copy())
        except (ImportError, OSError, KeyError, ValueError, RuntimeError, AttributeError) as exc:
            raise SentimentUnavailableError("FinBERT inference failed") from exc
    if any(row is None for row in results):
        raise SentimentUnavailableError("FinBERT inference returned an incomplete batch")
    return [row for row in results if row is not None]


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
    earliest: datetime | None = None,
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
        if earliest is not None and published_at < earliest:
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
