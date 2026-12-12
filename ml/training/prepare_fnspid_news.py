"""Normalize a bounded FNSPID news CSV sample for point-in-time research.

FNSPID is CC BY-NC 4.0. Treat midnight UTC rows as ambiguous date-only
placeholders and exclude them rather than assuming publication at midnight.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[2]
REQUIRED = {"Date", "Article_title", "Stock_symbol", "Url", "Publisher"}


def prepare(source: Path, output: Path, audit: Path) -> dict:
    frame = pd.read_csv(source, usecols=list(REQUIRED), on_bad_lines="skip", engine="python")
    if not REQUIRED.issubset(frame.columns):
        raise ValueError("FNSPID sample is missing required news columns")
    dates = pd.to_datetime(frame["Date"], utc=True, errors="coerce")
    explicit_zone = frame["Date"].fillna("").astype(str).str.contains(r"(?:UTC|Z|[+-]\d{2}:\d{2})$", regex=True)
    has_time = explicit_zone & dates.notna() & ((dates.dt.hour != 0) | (dates.dt.minute != 0) | (dates.dt.second != 0))
    cleaned = pd.DataFrame({
        "ticker": frame["Stock_symbol"].fillna("").astype(str).str.strip().str.upper(),
        "title": frame["Article_title"].fillna("").astype(str).str.strip(),
        "source": frame["Publisher"].fillna("").astype(str).str.strip(),
        "url": frame["Url"].fillna("").astype(str).str.strip(),
        "published_at": dates.dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
    })
    cleaned = cleaned[
        has_time
        & cleaned["ticker"].str.fullmatch(r"[A-Z]{1,5}")
        & cleaned["title"].str.len().between(1, 512)
        & cleaned["source"].str.len().gt(0)
        & cleaned["url"].str.startswith("https://")
    ].drop_duplicates(["ticker", "title", "published_at"])
    cleaned = cleaned.sort_values(["published_at", "ticker", "title"])
    output.parent.mkdir(parents=True, exist_ok=True)
    cleaned.to_csv(output, index=False)
    report = {
        "source": "FNSPID All_external.csv bounded byte-range sample",
        "license": "CC BY-NC 4.0; noncommercial educational use only",
        "source_sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "raw_parsed_rows": len(frame),
        "usable_precisely_timed_rows": len(cleaned),
        "tickers": int(cleaned["ticker"].nunique()),
        "distinct_publication_dates": int(pd.to_datetime(cleaned["published_at"]).dt.date.nunique()),
        "earliest": cleaned["published_at"].min() if not cleaned.empty else None,
        "latest": cleaned["published_at"].max() if not cleaned.empty else None,
        "notes": "This audit does not establish enough news coverage in every chronological model split.",
    }
    audit.parent.mkdir(parents=True, exist_ok=True)
    audit.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT / "ml/datasets/fnspid_news_sample.csv")
    parser.add_argument("--audit", type=Path, default=ROOT / "ml/evaluation/p2_fnspid_audit.json")
    args = parser.parse_args()
    print(json.dumps(prepare(args.source, args.output, args.audit), indent=2))
