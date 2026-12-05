"""Chronological baseline training & evaluation for FinPilot (Roadmap Phase 7).

Trains and compares:
  - E0: Naive Always-UP / majority benchmark
  - E1: StandardScaler + LogisticRegression (fitted strictly on train dates)
  - E2: RandomForestClassifier
  - E3: XGBClassifier with TimeSeriesSplit walk-forward hyperparameter tuning

Model selection uses ONLY validation-window metrics (F1 + ROC-AUC); the final
chronological test window remains untouched until reporting.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sqlite3
import sys
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import TimeSeriesSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.db.database import get_connection, initialize_database, utc_now  # noqa: E402
from app.services.feature_engineering import (  # noqa: E402
    FEATURE_SCHEMA_VERSION,
    MODEL_FEATURE_COLUMNS,
    build_labeled_dataset,
)
from app.services.market_data import get_stock_history  # noqa: E402

DEFAULT_UNIVERSE: tuple[str, ...] = (
    "AAPL",
    "MSFT",
    "NVDA",
    "GOOGL",
    "AMZN",
    "META",
    "JPM",
    "V",
)
ARTIFACT_DIR = ROOT / "ml" / "artifacts"
EVALUATION_DIR = ROOT / "ml" / "evaluation"
DATASET_DIR = ROOT / "ml" / "datasets"
ACTIVE_ARTIFACT_PATH = ARTIFACT_DIR / "active_model.joblib"
COMPARISON_JSON_PATH = EVALUATION_DIR / "p1_baseline_comparison.json"
REPORT_MD_PATH = EVALUATION_DIR / "p1_baseline_report.md"
MANIFEST_JSON_PATH = DATASET_DIR / "p1_training_manifest.json"

ROUND_TRIP_COST = 0.001  # 10 bps transaction cost assumption for educational backtest
XGB_CV_AUC_WEIGHT = 0.5
XGB_CV_F1_WEIGHT = 0.5
VALIDATION_AUC_WEIGHT = 0.55
VALIDATION_F1_WEIGHT = 0.45
BOTH_CLASSES_BONUS = 0.05
SINGLE_CLASS_PENALTY = -0.10


def _build_xgb_candidates() -> list[tuple[str, Any]]:
    try:
        from xgboost import XGBClassifier

        return [
            (
                "depth3_lr05",
                XGBClassifier(
                    n_estimators=140,
                    max_depth=3,
                    learning_rate=0.05,
                    subsample=0.85,
                    colsample_bytree=0.85,
                    reg_lambda=1.5,
                    eval_metric="logloss",
                    random_state=42,
                    n_jobs=2,
                ),
            ),
            (
                "depth4_lr03",
                XGBClassifier(
                    n_estimators=180,
                    max_depth=4,
                    learning_rate=0.03,
                    subsample=0.8,
                    colsample_bytree=0.8,
                    reg_lambda=2.0,
                    eval_metric="logloss",
                    random_state=42,
                    n_jobs=2,
                ),
            ),
        ]
    except ImportError:
        from sklearn.ensemble import HistGradientBoostingClassifier

        return [
            ("hgb_fallback", HistGradientBoostingClassifier(max_depth=4, learning_rate=0.05, random_state=42))
        ]


def _date_grouped_time_series_splits(
    sessions: pd.Series,
    n_splits: int = 4,
) -> Iterator[tuple[np.ndarray, np.ndarray]]:
    session_dates = sessions.map(lambda value: pd.Timestamp(value).date().isoformat()).to_numpy()
    unique_dates = np.array(sorted(pd.unique(session_dates)))
    if n_splits < 2 or len(unique_dates) <= n_splits:
        raise ValueError("date-grouped time-series splits require more dates than folds")

    splitter = TimeSeriesSplit(n_splits=n_splits)
    for train_date_indices, validation_date_indices in splitter.split(unique_dates):
        train_dates = unique_dates[train_date_indices]
        validation_dates = unique_dates[validation_date_indices]
        train_indices = np.flatnonzero(np.isin(session_dates, train_dates))
        validation_indices = np.flatnonzero(np.isin(session_dates, validation_dates))
        yield train_indices, validation_indices


def _select_xgb_via_walk_forward(train_df: pd.DataFrame) -> tuple[str, Any, float]:
    X_train = train_df[list(MODEL_FEATURE_COLUMNS)].to_numpy(dtype=float)
    y_train = train_df["target_up"].to_numpy(dtype=int)
    best_tag = ""
    best_score = -1.0
    best_estimator: Any = None

    for tag, proto in _build_xgb_candidates():
        fold_scores: list[float] = []
        for tr_idx, val_idx in _date_grouped_time_series_splits(train_df["session"]):
            if len(np.unique(y_train[tr_idx])) < 2 or len(np.unique(y_train[val_idx])) < 2:
                continue
            est = clone(proto)
            est.fit(X_train[tr_idx], y_train[tr_idx])
            probs = est.predict_proba(X_train[val_idx])[:, 1]
            preds = (probs >= 0.5).astype(int)
            auc = float(roc_auc_score(y_train[val_idx], probs))
            f1 = float(f1_score(y_train[val_idx], preds, zero_division=0))
            fold_scores.append(XGB_CV_AUC_WEIGHT * auc + XGB_CV_F1_WEIGHT * f1)

        mean_score = float(np.mean(fold_scores)) if fold_scores else 0.5
        if mean_score > best_score:
            best_score = mean_score
            best_tag = tag
            best_estimator = clone(proto)

    assert best_estimator is not None
    best_estimator.fit(X_train, y_train)
    return best_tag, best_estimator, round(best_score, 4)


def _evaluate_split(
    estimator: Any,
    split_df: pd.DataFrame,
) -> dict[str, Any]:
    X = split_df[list(MODEL_FEATURE_COLUMNS)].to_numpy(dtype=float)
    y = split_df["target_up"].to_numpy(dtype=int)
    probs = estimator.predict_proba(X)[:, 1]
    preds = (probs >= 0.5).astype(int)

    acc = float(accuracy_score(y, preds))
    prec = float(precision_score(y, preds, zero_division=0))
    rec = float(recall_score(y, preds, zero_division=0))
    f1 = float(f1_score(y, preds, zero_division=0))
    auc = (
        float(roc_auc_score(y, probs))
        if len(np.unique(y)) > 1 and len(np.unique(probs)) > 1
        else 0.5
    )
    cm = confusion_matrix(y, preds, labels=[0, 1]).tolist()

    # Invest equally across UP signals for one session, or stay in cash; charge a round-trip fee.
    work = split_df[["session", "ticker", "next_return"]].copy()
    work["signal"] = preds
    daily_parts: list[float] = []
    for _, grp in work.groupby("session", sort=True):
        active = grp[grp["signal"] == 1]
        if active.empty:
            daily_parts.append(0.0)
        else:
            gross = float(active["next_return"].mean())
            daily_parts.append(gross - ROUND_TRIP_COST)

    equity = np.cumprod(1.0 + np.array(daily_parts, dtype=float))
    cum_return = float(equity[-1] - 1.0) if len(equity) > 0 else 0.0
    peaks = np.maximum.accumulate(np.insert(equity, 0, 1.0))[1:]
    drawdowns = (peaks - equity) / np.where(peaks > 0, peaks, 1.0)
    max_dd = float(np.max(drawdowns)) if len(drawdowns) > 0 else 0.0

    return {
        "n_observations": int(len(split_df)),
        "evaluation_start": str(split_df["session"].min()),
        "evaluation_end": str(split_df["session"].max()),
        "positive_rate": round(float(y.mean()), 4),
        "accuracy": round(acc, 4),
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "f1": round(f1, 4),
        "roc_auc": round(auc, 4),
        "backtest_return": round(cum_return, 4),
        "max_drawdown": round(max_dd, 4),
        "confusion_matrix": cm,
    }


def chronological_date_split(dataset: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Split strictly by ordered unique session dates (70% train / 15% val / 15% test)."""
    unique_dates = sorted(dataset["session"].unique())
    n_dates = len(unique_dates)
    if n_dates < 20:
        raise ValueError(f"Need at least 20 unique sessions for chronological split; got {n_dates}.")
    train_cut = unique_dates[int(n_dates * 0.70) - 1]
    val_cut = unique_dates[int(n_dates * 0.85) - 1]

    train_df = dataset[dataset["session"] <= train_cut].copy()
    val_df = dataset[(dataset["session"] > train_cut) & (dataset["session"] <= val_cut)].copy()
    test_df = dataset[dataset["session"] > val_cut].copy()
    return train_df, val_df, test_df


def _final_validation_selection_score(
    roc_auc: float,
    f1: float,
    predicts_both_classes: bool,
) -> float:
    class_adjustment = BOTH_CLASSES_BONUS if predicts_both_classes else SINGLE_CLASS_PENALTY
    return (
        VALIDATION_AUC_WEIGHT * roc_auc
        + VALIDATION_F1_WEIGHT * f1
        + class_adjustment
    )


def sync_models_to_database(report: dict[str, Any], connection: sqlite3.Connection | None = None) -> None:
    """Persist trained model versions and train/validation/test metrics into SQLite."""
    owns_conn = connection is None
    conn = get_connection() if owns_conn else connection
    assert conn is not None

    try:
        now = utc_now()
        winner_version = report["selected_active_version"]
        train_start = report["splits"]["train"]["start"]
        train_end = report["splits"]["train"]["end"]

        # Demote any previously active model so the unique active index is respected.
        conn.execute(
            "UPDATE model_versions SET status = 'previous' WHERE status = 'active' AND version != ?",
            (winner_version,),
        )

        for exp in report["experiments"]:
            if exp["version"] == "naive-up-v1":
                continue  # Benchmark only, not a deployable classifier artifact
            status = "active" if exp["version"] == winner_version else "candidate"
            artifact_rel = (
                "ml/artifacts/active_model.joblib"
                if status == "active"
                else f"ml/evaluation/{exp['version']}_candidate"
            )
            conn.execute(
                """
                INSERT INTO model_versions
                    (name, version, status, artifact_path, feature_schema_version,
                     training_period_start, training_period_end, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(name, version) DO UPDATE SET
                    status = excluded.status,
                    artifact_path = excluded.artifact_path,
                    feature_schema_version = excluded.feature_schema_version,
                    training_period_start = excluded.training_period_start,
                    training_period_end = excluded.training_period_end
                """,
                (
                    exp["name"],
                    exp["version"],
                    status,
                    artifact_rel,
                    FEATURE_SCHEMA_VERSION,
                    train_start,
                    train_end,
                    now,
                ),
            )
            mv_row = conn.execute(
                "SELECT id FROM model_versions WHERE name = ? AND version = ?",
                (exp["name"], exp["version"]),
            ).fetchone()
            mv_id = int(mv_row["id"])

            conn.execute("DELETE FROM model_metrics WHERE model_version_id = ?", (mv_id,))
            for split_name in ("train", "validation", "test"):
                m = exp["metrics"][split_name]
                conn.execute(
                    """
                    INSERT INTO model_metrics
                        (model_version_id, split_name, evaluation_start, evaluation_end,
                         n_observations, accuracy, precision_score, recall_score, f1,
                         backtest_return, max_drawdown, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        mv_id,
                        split_name,
                        m["evaluation_start"],
                        m["evaluation_end"],
                        m["n_observations"],
                        m["accuracy"],
                        m["precision"],
                        m["recall"],
                        m["f1"],
                        m["backtest_return"],
                        m["max_drawdown"],
                        now,
                    ),
                )
        if owns_conn:
            conn.commit()
    finally:
        if owns_conn:
            conn.close()


def _write_markdown_report(report: dict[str, Any]) -> str:
    lines = [
        "# P1 Baseline Model Comparison Report",
        "",
        f"- **Generated at:** `{report['generated_at']}`",
        f"- **Ticker universe:** `{', '.join(report['tickers'])}`",
        f"- **Feature schema:** `{report['feature_schema_version']}` ({len(report['feature_columns'])} features)",
        f"- **Price policy:** `yfinance` daily completed bars (`auto_adjust=True`)",
        f"- **Target:** `{report['target_definition']}`",
        f"- **Selection policy:** XGBoost candidate tuning uses {report['selection_policy']['xgb_cv']}; "
        f"final model selection uses {report['selection_policy']['final_validation']}. "
        "The held-out test split is not used for selection.",
        f"- **Backtest assumption:** `{report['backtest_policy']}`",
        f"- **Chronological splits:** Train `{report['splits']['train']['start']} → {report['splits']['train']['end']}` "
        f"({report['splits']['train']['rows']} rows) | Validation `{report['splits']['validation']['start']} → "
        f"{report['splits']['validation']['end']}` ({report['splits']['validation']['rows']} rows) | "
        f"Untouched Test `{report['splits']['test']['start']} → {report['splits']['test']['end']}` "
        f"({report['splits']['test']['rows']} rows)",
        f"- **Selected active model (by validation score):** `{report['selected_active_version']}` ({report['selected_active_name']})",
        "",
        "## Untouched Chronological Test-Set Metrics",
        "",
        "| Experiment | Version | Accuracy | Precision | Recall | F1 | ROC-AUC | Cost-Aware Backtest | Max Drawdown |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for exp in report["experiments"]:
        t = exp["metrics"]["test"]
        lines.append(
            f"| {exp['experiment_id']} — {exp['name']} | `{exp['version']}` | "
            f"{t['accuracy']:.4f} | {t['precision']:.4f} | {t['recall']:.4f} | "
            f"{t['f1']:.4f} | {t['roc_auc']:.4f} | {t['backtest_return']:+.2%} | {t['max_drawdown']:.2%} |"
        )

    lines.extend(
        [
            "",
            "## Per-Ticker Test Accuracy (Selected Active Model)",
            "",
            "| Ticker | Test Samples | Test Accuracy | Positive Rate |",
            "|---|---:|---:|---:|",
        ]
    )
    for tk, tk_stats in report["per_ticker_test"].items():
        lines.append(
            f"| `{tk}` | {tk_stats['n']} | {tk_stats['accuracy']:.4f} | {tk_stats['positive_rate']:.4f} |"
        )

    lines.extend(
        [
            "",
            "## Honest Interpretation Notes",
            "",
            "- Daily equity direction has a low signal-to-noise ratio; near-50% accuracy is normal and reported without cherry-picking.",
            "- Probabilities are **uncalibrated** model scores (`calibrated: false`) and must not be presented as guaranteed win rates.",
            "- Model selection used validation data only; the held-out test window remains reserved for final reporting.",
            "",
        ]
    )
    return "\n".join(lines)


def train_and_evaluate(
    ohlcv_by_ticker: dict[str, pd.DataFrame] | None = None,
    *,
    period: str = "2y",
    persist_files: bool = True,
    sync_db: bool = True,
) -> dict[str, Any]:
    if ohlcv_by_ticker is None:
        ohlcv_by_ticker = {}
        for symbol in DEFAULT_UNIVERSE:
            res = get_stock_history(symbol, period=period, use_cache=False)
            ohlcv_by_ticker[symbol] = res.frame

    dataset = build_labeled_dataset(ohlcv_by_ticker)
    if dataset.empty:
        raise RuntimeError("Labeled dataset is empty; cannot train baseline models.")

    train_df, val_df, test_df = chronological_date_split(dataset)
    X_train = train_df[list(MODEL_FEATURE_COLUMNS)].to_numpy(dtype=float)
    y_train = train_df["target_up"].to_numpy(dtype=int)

    # E0: Naive majority / always-UP benchmark
    e0 = DummyClassifier(strategy="constant", constant=1)
    e0.fit(X_train, y_train)

    # E1: Scaled Logistic Regression (scaler fitted strictly on X_train)
    e1 = Pipeline(
        [
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(C=0.5, class_weight="balanced", max_iter=500, random_state=42)),
        ]
    )
    e1.fit(X_train, y_train)

    # E2: Random Forest
    e2 = RandomForestClassifier(
        n_estimators=200,
        max_depth=5,
        min_samples_leaf=15,
        class_weight="balanced_subsample",
        random_state=42,
        n_jobs=2,
    )
    e2.fit(X_train, y_train)

    # E3: XGBoost tuned via walk-forward TimeSeriesSplit on train
    xgb_tag, e3, xgb_cv_score = _select_xgb_via_walk_forward(train_df)

    candidates: list[tuple[str, str, str, Any, str]] = [
        ("E0", "Naive Always-UP Benchmark", "naive-up-v1", e0, "Constant UP baseline"),
        ("E1", "Logistic Regression", "logreg-p1-v1", e1, "StandardScaler + L2 LogisticRegression"),
        ("E2", "Random Forest", "rf-p1-v1", e2, "200 trees, max_depth=5, balanced_subsample"),
        ("E3", "XGBoost", "xgb-p1-v1", e3, f"TimeSeriesSplit walk-forward ({xgb_tag}, cv={xgb_cv_score})"),
    ]

    experiments: list[dict[str, Any]] = []
    best_choice: tuple[float, str, str, Any] | None = None

    for exp_id, name, version, est, notes in candidates:
        split_metrics = {
            "train": _evaluate_split(est, train_df),
            "validation": _evaluate_split(est, val_df),
            "test": _evaluate_split(est, test_df),
        }
        val_m = split_metrics["validation"]
        # Composite validation score; penalize degenerate single-class predictors
        preds_val = (est.predict_proba(val_df[list(MODEL_FEATURE_COLUMNS)].to_numpy(dtype=float))[:, 1] >= 0.5).astype(int)
        both_classes_predicted = int(len(np.unique(preds_val)) == 2)
        selection_score = _final_validation_selection_score(
            val_m["roc_auc"],
            val_m["f1"],
            bool(both_classes_predicted),
        )
        experiments.append(
            {
                "experiment_id": exp_id,
                "name": name,
                "version": version,
                "notes": notes,
                "validation_selection_score": round(selection_score, 4),
                "metrics": split_metrics,
            }
        )
        if exp_id != "E0":
            if best_choice is None or selection_score > best_choice[0]:
                best_choice = (selection_score, version, name, est)

    assert best_choice is not None
    _, winner_version, winner_name, winner_est = best_choice

    # Compute per-ticker accuracy on untouched test split for the winning model
    per_ticker_test: dict[str, dict[str, Any]] = {}
    for tk, grp in test_df.groupby("ticker", sort=True):
        X_tk = grp[list(MODEL_FEATURE_COLUMNS)].to_numpy(dtype=float)
        y_tk = grp["target_up"].to_numpy(dtype=int)
        preds_tk = (winner_est.predict_proba(X_tk)[:, 1] >= 0.5).astype(int)
        per_ticker_test[str(tk)] = {
            "n": int(len(grp)),
            "accuracy": round(float(accuracy_score(y_tk, preds_tk)), 4),
            "positive_rate": round(float(y_tk.mean()), 4),
        }

    checksum = hashlib.sha256(
        pd.util.hash_pandas_object(dataset[["ticker", "session", "Close", "target_up"]], index=False).values.tobytes()
    ).hexdigest()[:16]

    generated_at = datetime.now(timezone.utc).isoformat()
    report: dict[str, Any] = {
        "generated_at": generated_at,
        "tickers": sorted(ohlcv_by_ticker.keys()),
        "period": period,
        "price_adjustment": "yfinance auto_adjust=True (completed daily bars)",
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "feature_columns": list(MODEL_FEATURE_COLUMNS),
        "target_definition": (
            "UP if the next expected NYSE session close is higher; otherwise non-UP (flat or down)."
        ),
        "selection_policy": {
            "xgb_cv": (
                f"4-fold date-grouped expanding TimeSeriesSplit; "
                f"{XGB_CV_AUC_WEIGHT:.2f}*ROC-AUC + {XGB_CV_F1_WEIGHT:.2f}*F1"
            ),
            "final_validation": (
                f"{VALIDATION_AUC_WEIGHT:.2f}*ROC-AUC + {VALIDATION_F1_WEIGHT:.2f}*F1 "
                f"+ {BOTH_CLASSES_BONUS:.2f} when both classes are predicted, "
                f"otherwise {SINGLE_CLASS_PENALTY:.2f}"
            ),
            "held_out_test_used_for_selection": False,
        },
        "backtest_policy": (
            "Equal-weight across UP signals for one session, cash when no signals, "
            "0.10% round-trip cost per active session."
        ),
        "dataset_rows": int(len(dataset)),
        "dataset_checksum": checksum,
        "splits": {
            "train": {
                "rows": int(len(train_df)),
                "start": str(train_df["session"].min()),
                "end": str(train_df["session"].max()),
            },
            "validation": {
                "rows": int(len(val_df)),
                "start": str(val_df["session"].min()),
                "end": str(val_df["session"].max()),
            },
            "test": {
                "rows": int(len(test_df)),
                "start": str(test_df["session"].min()),
                "end": str(test_df["session"].max()),
            },
        },
        "selected_active_version": winner_version,
        "selected_active_name": winner_name,
        "experiments": experiments,
        "per_ticker_test": per_ticker_test,
    }

    if persist_files:
        ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
        EVALUATION_DIR.mkdir(parents=True, exist_ok=True)
        DATASET_DIR.mkdir(parents=True, exist_ok=True)

        artifact_bundle = {
            "estimator": winner_est,
            "model_version": winner_version,
            "model_name": winner_name,
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "feature_columns": list(MODEL_FEATURE_COLUMNS),
            "calibrated": False,
            "trained_at": generated_at,
            "train_start": report["splits"]["train"]["start"],
            "train_end": report["splits"]["train"]["end"],
        }
        joblib.dump(artifact_bundle, ACTIVE_ARTIFACT_PATH)
        COMPARISON_JSON_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
        REPORT_MD_PATH.write_text(_write_markdown_report(report), encoding="utf-8")
        MANIFEST_JSON_PATH.write_text(
            json.dumps(
                {
                    "generated_at": generated_at,
                    "tickers": report["tickers"],
                    "period": period,
                    "price_adjustment": report["price_adjustment"],
                    "feature_schema_version": FEATURE_SCHEMA_VERSION,
                    "feature_columns": list(MODEL_FEATURE_COLUMNS),
                    "target_definition": report["target_definition"],
                    "selection_policy": report["selection_policy"],
                    "backtest_policy": report["backtest_policy"],
                    "dataset_rows": report["dataset_rows"],
                    "dataset_checksum": checksum,
                    "splits": report["splits"],
                },
                indent=2,
            ),
            encoding="utf-8",
        )

    if sync_db:
        initialize_database()
        sync_models_to_database(report)

    return report


if __name__ == "__main__":
    summary = train_and_evaluate()
    print(
        f"Active model: {summary['selected_active_version']} ({summary['selected_active_name']}) | "
        f"Dataset rows: {summary['dataset_rows']}"
    )
    for item in summary["experiments"]:
        tm = item["metrics"]["test"]
        print(
            f"  {item['experiment_id']} ({item['version']}): "
            f"test_acc={tm['accuracy']:.4f}, f1={tm['f1']:.4f}, auc={tm['roc_auc']:.4f}"
        )
