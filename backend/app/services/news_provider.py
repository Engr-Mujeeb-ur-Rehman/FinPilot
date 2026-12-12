"""Bounded, local headline import. No third-party news service is contacted."""

from __future__ import annotations

import csv
import os
from pathlib import Path
from urllib.parse import urlsplit


REQUIRED_COLUMNS = {"ticker", "title", "source", "published_at", "url"}
MAX_FILE_BYTES = 5_000_000
MAX_ROWS = 20_000


class LocalNewsUnavailable(Exception):
    """The optional local news import is missing or invalid."""


def local_news_configured() -> bool:
    return bool(os.environ.get("FINPILOT_HEADLINES_CSV", "").strip())


def load_local_headlines(ticker: str) -> list[dict[str, object]]:
    """Load a small, explicitly configured CSV; preserve source provenance."""
    configured = os.environ.get("FINPILOT_HEADLINES_CSV", "").strip()
    if not configured:
        raise LocalNewsUnavailable("not_configured")
    path = Path(configured).expanduser()
    try:
        if not path.is_file() or path.stat().st_size > MAX_FILE_BYTES:
            raise LocalNewsUnavailable("source_unavailable")
        with path.open("r", encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream)
            if not reader.fieldnames or not REQUIRED_COLUMNS.issubset(reader.fieldnames):
                raise LocalNewsUnavailable("source_unavailable")
            matched: list[dict[str, object]] = []
            for count, row in enumerate(reader, start=1):
                if count > MAX_ROWS:
                    raise LocalNewsUnavailable("source_unavailable")
                if str(row.get("ticker", "")).strip().upper() != ticker:
                    continue
                try:
                    url = urlsplit(str(row.get("url") or "").strip())
                except ValueError:
                    continue
                if url.scheme in {"https", "http"} and url.hostname and not url.username:
                    matched.append(row)
            return matched
    except (OSError, UnicodeError, csv.Error) as exc:
        raise LocalNewsUnavailable("source_unavailable") from exc
