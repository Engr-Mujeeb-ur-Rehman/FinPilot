"""Train and screen a technical challenger without activating it."""

from datetime import date

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import balanced_accuracy_score, f1_score, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from app.services.feature_engineering import FEATURE_SCHEMA_VERSION, MODEL_FEATURE_COLUMNS


def evaluate_candidate(rows: pd.DataFrame, champion: dict, holdout_start: str) -> tuple[dict, object]:
    """Compare both estimators on a shared holdout, purging boundary targets."""
    columns = list(MODEL_FEATURE_COLUMNS)
    if champion.get("feature_schema_version") != FEATURE_SCHEMA_VERSION or list(
        champion.get("feature_columns", ())
    ) != columns:
        raise ValueError("The active model uses a different feature schema")
    holdout_start = date.fromisoformat(holdout_start).isoformat()
    train_end = champion.get("train_end")
    if not train_end or holdout_start <= date.fromisoformat(str(train_end)).isoformat():
        raise ValueError("Holdout must start after the active model's documented training end")

    rows = rows.copy()
    for name in ("session", "target_session"):
        rows[name] = pd.to_datetime(rows[name], errors="raise").dt.strftime("%Y-%m-%d")
    if rows[["session", "target_session"]].isna().any().any() or (
        rows["target_session"] <= rows["session"]
    ).any():
        raise ValueError("Each row needs a valid target session after its feature session")
    if rows.duplicated(["session", "ticker"]).any():
        raise ValueError("Each ticker and feature session must appear once")
    train = rows[rows["target_session"] < holdout_start]
    holdout = rows[rows["session"] >= holdout_start]
    for name, split in (("Training", train), ("Holdout", holdout)):
        if len(split) < 100 or split["session"].nunique() < 30 or set(split["target_up"]) != {0, 1}:
            raise ValueError(f"{name} requires 100 rows, 30 sessions, and both outcome classes")
        if not np.isfinite(split[columns].to_numpy(dtype=float)).all():
            raise ValueError(f"{name} has invalid technical features")

    challenger = make_pipeline(StandardScaler(), LogisticRegression(class_weight="balanced", max_iter=1000))
    challenger.fit(train[columns].to_numpy(dtype=float), train["target_up"])
    features = holdout[columns].to_numpy(dtype=float)
    actual = holdout["target_up"]
    returns = holdout["next_return"].to_numpy(dtype=float)
    if not np.isfinite(returns).all():
        raise ValueError("Holdout has invalid realized returns")
    round_trip_cost = 0.002

    def metrics(estimator):
        probabilities = estimator.predict_proba(features)[:, 1]
        predicted = probabilities >= 0.5
        return {
            "roc_auc": float(roc_auc_score(actual, probabilities)),
            "balanced_accuracy": float(balanced_accuracy_score(actual, predicted)),
            "f1": float(f1_score(actual, predicted, zero_division=0)),
            "mean_net_return": float(np.where(predicted, returns - round_trip_cost, 0).mean()),
        }

    active_metrics = metrics(champion["estimator"])
    candidate_metrics = metrics(challenger)
    eligible = (
        candidate_metrics["roc_auc"] - active_metrics["roc_auc"] >= 0.01
        and candidate_metrics["balanced_accuracy"] >= active_metrics["balanced_accuracy"]
        and candidate_metrics["roc_auc"] > 0.5
        and candidate_metrics["mean_net_return"] >= active_metrics["mean_net_return"]
    )
    return {
        "status": "candidate" if eligible else "rejected",
        "active_version": champion["model_version"],
        "training_rows": len(train),
        "training_target_end": train["target_session"].max(),
        "holdout_rows": len(holdout),
        "holdout_start": holdout["session"].min(),
        "holdout_end": holdout["session"].max(),
        "active": active_metrics,
        "candidate": candidate_metrics,
        "thresholds": {
            "minimum_auc_gain": 0.01, "minimum_auc_exclusive": 0.5,
            "allow_balanced_accuracy_drop": False, "allow_mean_net_return_drop": False,
            "round_trip_cost": round_trip_cost,
        },
    }, challenger
