"""Compare technical and technical+FinBERT direction models on identical dated rows.

This research command never promotes a serving model. Headlines must have a
real ticker and timezone-aware publication timestamp; undated PhraseBank data
is deliberately incompatible with this experiment.
"""

from __future__ import annotations

import argparse
from bisect import bisect_left
from datetime import datetime, timedelta
import json
from pathlib import Path
import sys

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.feature_engineering import MODEL_FEATURE_COLUMNS, build_labeled_dataset
from app.services.sentiment import classify_finbert

SENTIMENT_COLUMNS = ("sent_positive", "sent_neutral", "sent_negative", "sent_count")


def _aware(value: object) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.fromisoformat(value.strip().replace(" UTC", "+00:00").replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo is not None and parsed.utcoffset() is not None else None


def align_headlines(dataset: pd.DataFrame, headlines: pd.DataFrame, *, scorer=classify_finbert) -> pd.DataFrame:
    required = {"ticker", "title", "source", "published_at"}
    if not required.issubset(headlines.columns):
        raise ValueError(f"Headlines must include {sorted(required)}")
    if len(headlines) > 50_000:
        raise ValueError("Filter the headline input to at most 50,000 rows")
    import pandas_market_calendars as calendars

    sessions = sorted(pd.to_datetime(dataset["session"]).dt.date.unique())
    schedule = calendars.get_calendar("NYSE").schedule(
        start_date=sessions[0] - timedelta(days=10), end_date=sessions[-1]
    )
    close_dates = schedule.index.strftime("%Y-%m-%d").tolist()
    closes = [stamp.to_pydatetime() for stamp in schedule["market_close"]]
    by_ticker: dict[str, set[str]] = {}
    for ticker, group in dataset.groupby("ticker"):
        by_ticker[str(ticker)] = set(pd.to_datetime(group["session"]).dt.date.astype(str))

    accepted: list[tuple[str, str, str]] = []
    seen = set()
    for row in headlines.itertuples(index=False):
        ticker = str(getattr(row, "ticker", "")).strip().upper()
        title_value = getattr(row, "title", None)
        source_value = getattr(row, "source", None)
        title = title_value.strip() if isinstance(title_value, str) else ""
        source = source_value.strip() if isinstance(source_value, str) else ""
        published = _aware(getattr(row, "published_at", None))
        if ticker not in by_ticker or not title or not source or published is None:
            continue
        position = bisect_left(closes, published)
        if 0 < position < len(closes) and close_dates[position] in by_ticker[ticker]:
            key = (ticker, published, title.casefold())
            if key not in seen:
                seen.add(key)
                accepted.append((ticker, close_dates[position], title[:512]))
    if not accepted:
        raise ValueError("No point-in-time usable headlines overlap price sessions")
    grouped: dict[tuple[str, str], list[dict[str, float]]] = {}
    for start in range(0, len(accepted), 20):
        batch = accepted[start:start + 20]
        scored = scorer([title for _, _, title in batch])
        if len(scored) != len(batch):
            raise ValueError("Classifier returned an incomplete batch")
        for (ticker, session, _), probabilities in zip(batch, scored):
            if set(probabilities) != {"positive", "neutral", "negative"}:
                raise ValueError("Classifier returned incomplete probabilities")
            grouped.setdefault((ticker, session), []).append(probabilities)
    result = dataset.copy()
    result["session"] = pd.to_datetime(result["session"]).dt.date.astype(str)
    for column in SENTIMENT_COLUMNS:
        result[column] = 0.0
    for index, row in result.iterrows():
        values = grouped.get((str(row["ticker"]), str(row["session"])))
        if values:
            result.at[index, "sent_positive"] = float(np.mean([item["positive"] for item in values]))
            result.at[index, "sent_neutral"] = float(np.mean([item["neutral"] for item in values]))
            result.at[index, "sent_negative"] = float(np.mean([item["negative"] for item in values]))
            result.at[index, "sent_count"] = float(len(values))
    return result


def compare_models(prices: dict[str, pd.DataFrame], headlines: pd.DataFrame, *, scorer=classify_finbert) -> dict:
    dataset = build_labeled_dataset(prices)
    if dataset.empty:
        raise ValueError("No labeled technical price rows are available")
    aligned = align_headlines(dataset, headlines, scorer=scorer)
    news_rows = aligned[aligned["sent_count"] > 0]
    if len(news_rows) < 30 or news_rows["session"].nunique() < 15 or news_rows["ticker"].nunique() < 2:
        raise ValueError("Need at least 30 news-bearing rows across 15 sessions and 2 tickers")
    dates = np.array(sorted(aligned["session"].unique()))
    if len(dates) < 60:
        raise ValueError("Need at least 60 chronological price sessions")
    first = int(len(dates) * 0.6)
    second = int(len(dates) * 0.8)
    # Purge the final train/validation date because its next-session target
    # belongs to the following split.
    train = aligned[aligned["session"].isin(dates[:first - 1])]
    validation = aligned[aligned["session"].isin(dates[first:second - 1])]
    test = aligned[aligned["session"].isin(dates[second:])]
    if min(len(train), len(validation), len(test)) < 20:
        raise ValueError("Each chronological split needs at least 20 rows")
    for name, split in (("train", train), ("validation", validation), ("test", test)):
        news_split = split[split["sent_count"] > 0]
        if len(news_split) < 10 or news_split["session"].nunique() < 5:
            raise ValueError(f"{name} split needs at least 10 news-bearing rows across 5 sessions")

    def evaluate(columns: list[str]) -> tuple[dict, object]:
        model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, class_weight="balanced", random_state=42))
        model.fit(train[columns], train["target_up"])
        metrics = {}
        for name, split in (("validation", validation), ("test", test)):
            y = split["target_up"].to_numpy(dtype=int)
            probability = model.predict_proba(split[columns])[:, 1]
            predicted = (probability >= 0.5).astype(int)
            metrics[name] = {
                "rows": len(split),
                "accuracy": float(accuracy_score(y, predicted)),
                "f1": float(f1_score(y, predicted, zero_division=0)),
                "roc_auc": float(roc_auc_score(y, probability)) if len(np.unique(y)) == 2 else None,
            }
        return metrics, model

    technical, _ = evaluate(list(MODEL_FEATURE_COLUMNS))
    combined, _ = evaluate([*MODEL_FEATURE_COLUMNS, *SENTIMENT_COLUMNS])
    return {
        "scope": "research comparison only; no serving model promotion",
        "samples_identical": True,
        "rows": len(aligned),
        "news_bearing_rows": len(news_rows),
        "tickers": sorted(aligned["ticker"].unique().tolist()),
        "splits": {
            "train": {"rows": len(train), "start": str(train["session"].min()), "end": str(train["session"].max())},
            "validation": {"rows": len(validation), "start": str(validation["session"].min()), "end": str(validation["session"].max())},
            "test": {"rows": len(test), "start": str(test["session"].min()), "end": str(test["session"].max())},
        },
        "technical": technical,
        "combined": combined,
        "selected_by_validation_f1": "combined" if combined["validation"]["f1"] > technical["validation"]["f1"] else "technical",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prices-dir", type=Path, required=True, help="Directory of TICKER.csv OHLCV files")
    parser.add_argument("--headlines", type=Path, required=True, help="CSV: ticker,title,source,published_at")
    parser.add_argument("--report", type=Path, default=ROOT / "ml/evaluation/p2_comparison.json")
    parser.add_argument("--start", default=None, help="First price session (YYYY-MM-DD), including indicator warm-up")
    parser.add_argument("--end", default=None, help="Last price session (YYYY-MM-DD)")
    args = parser.parse_args()
    prices = {}
    for path in sorted(args.prices_dir.glob("*.csv")):
        frame = pd.read_csv(path)
        frame.columns = [str(column).strip().lower() for column in frame.columns]
        if not {"date", "open", "high", "low", "close", "volume"}.issubset(frame.columns):
            continue
        if "adj close" in frame.columns:
            ratio = frame["adj close"] / frame["close"]
            for column in ("open", "high", "low", "close"):
                frame[column] = frame[column] * ratio
        frame["date"] = pd.to_datetime(frame["date"]).dt.date.astype(str)
        if args.start:
            frame = frame[frame["date"] >= args.start]
        if args.end:
            frame = frame[frame["date"] <= args.end]
        prices[path.stem.upper()] = frame.rename(columns={
            "open": "Open", "high": "High", "low": "Low", "close": "Close", "volume": "Volume"
        }).set_index("date").sort_index()
    report = compare_models(prices, pd.read_csv(args.headlines))
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
