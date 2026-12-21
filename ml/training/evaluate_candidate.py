"""Evaluate an offline P3 candidate using completed, adjustment-consistent OHLCV."""

import argparse
import json
from pathlib import Path
import sys
from uuid import uuid4

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.ml.candidate import evaluate_candidate
from app.ml.lifecycle import change_release, save_candidate
from app.ml.predictor import ACTIVE_ARTIFACT_PATH, COMPARISON_JSON_PATH, RELEASE_DIR, load_active_bundle
from app.db.database import initialize_database
from app.services.feature_engineering import build_labeled_dataset
from app.services.market_data import normalize_ohlcv_frame, validate_ticker


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prices-dir", type=Path, help="One Date,Open,High,Low,Close,Volume CSV per ticker")
    parser.add_argument("--holdout-start", help="First untouched feature date in YYYY-MM-DD format")
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--promote", metavar="CANDIDATE_ID")
    action.add_argument("--rollback", action="store_true")
    parser.add_argument("--reason", help="Required for promotion or rollback")
    args = parser.parse_args()
    initialize_database()
    if args.promote or args.rollback:
        if not args.reason or args.prices_dir or args.holdout_start:
            parser.error("Release changes require --reason and take no price or holdout arguments")
        try:
            released = change_release(RELEASE_DIR, ACTIVE_ARTIFACT_PATH, candidate_id=args.promote, reason=args.reason)
        except (ValueError, OSError) as exc:
            parser.error(str(exc))
        print(json.dumps(released["history"][0], indent=2))
        return
    if not args.prices_dir or not args.holdout_start:
        parser.error("Training requires --prices-dir and --holdout-start")

    prices = {}
    for path in sorted(args.prices_dir.glob("*.csv")):
        symbol = validate_ticker(path.stem)
        if symbol in prices:
            parser.error(f"Duplicate ticker CSV: {symbol}")
        frame = pd.read_csv(path)
        frame["Date"] = pd.to_datetime(frame["Date"], format="%Y-%m-%d")
        if frame["Date"].duplicated().any():
            parser.error(f"Duplicate session in {path.name}")
        prices[symbol] = normalize_ohlcv_frame(frame.set_index("Date"))
    labeled = build_labeled_dataset(prices)
    if labeled.empty:
        parser.error("No eligible completed-bar rows were found")
    champion = load_active_bundle()
    if COMPARISON_JSON_PATH.is_file():
        baseline = json.loads(COMPARISON_JSON_PATH.read_text(encoding="utf-8"))
        known_versions = {model["version"] for model in baseline["experiments"]}
        if (
            champion["model_version"] in known_versions
            and args.holdout_start <= baseline["splits"]["test"]["end"]
        ):
            parser.error("Use an untouched holdout after the baseline's published test period")
    try:
        report, estimator = evaluate_candidate(labeled, champion, args.holdout_start)
        bundle = {
            "estimator": estimator,
            "model_version": f"p3-logistic-{uuid4().hex[:12]}",
            "model_name": "Technical Logistic Regression",
            "feature_schema_version": champion["feature_schema_version"],
            "feature_columns": champion["feature_columns"],
            "train_end": report["training_target_end"],
            "calibrated": False,
        }
        record = save_candidate(RELEASE_DIR, report, bundle)
    except ValueError as exc:
        parser.error(str(exc))
    print(json.dumps(record, indent=2))


if __name__ == "__main__":
    main()
