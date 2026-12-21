"""Model registry & prediction inference service (Roadmap Phase 8)."""

from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
import threading
from typing import Any

import joblib
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.db.database import get_connection, utc_now
from app.ml.lifecycle import serving_artifact
from app.services.feature_engineering import FEATURE_SCHEMA_VERSION, MODEL_FEATURE_COLUMNS

ROOT = Path(__file__).resolve().parents[3]
ACTIVE_ARTIFACT_PATH = ROOT / "ml" / "artifacts" / "active_model.joblib"
COMPARISON_JSON_PATH = ROOT / "ml" / "evaluation" / "p1_baseline_comparison.json"
RELEASE_DIR = ACTIVE_ARTIFACT_PATH.parent / "releases"


@dataclass(frozen=True)
class PredictionScore:
    direction: str  # 'UP' | 'DOWN'
    predicted_direction: int  # 1 | 0
    probability_up: float
    confidence_tier: str  # 'low' | 'moderate' | 'high'
    calibrated: bool
    model_version: str
    model_name: str
    model_version_id: int
    feature_schema_version: str
    model_score_label: str


_bundle_cache: dict[str, Any] | None = None
_bundle_key: tuple[Path, int] | None = None
_lock = threading.Lock()


def classify_confidence(probability_up: float) -> str:
    """Classify score separation from 0.50 into low / moderate / high confidence."""
    margin = abs(probability_up - 0.5)
    if margin >= 0.12:
        return "high"
    if margin >= 0.05:
        return "moderate"
    return "low"


def _build_bootstrap_bundle() -> dict[str, Any]:
    """Deterministic fallback classifier used only when active_model.joblib is absent (e.g. fresh CI)."""
    rng = np.random.default_rng(42)
    X = rng.normal(0.0, 0.03, size=(240, len(MODEL_FEATURE_COLUMNS)))
    # Weak momentum/RSI synthetic decision boundary so probabilities stay realistic in [0.35, 0.65]
    logits = 2.0 * X[:, 0] + 1.5 * X[:, 4] - 0.5 * X[:, 7]
    y = (logits + rng.normal(0.0, 0.08, size=240) > 0).astype(int)
    pipe = Pipeline(
        [
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(C=0.5, random_state=42)),
        ]
    )
    pipe.fit(X, y)
    return {
        "estimator": pipe,
        "model_version": "baseline-v1",
        "model_name": "Logistic Regression (Bootstrap)",
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "feature_columns": list(MODEL_FEATURE_COLUMNS),
        "calibrated": False,
    }


def load_active_bundle() -> dict[str, Any]:
    global _bundle_cache, _bundle_key
    with _lock:
        path = serving_artifact(RELEASE_DIR, ACTIVE_ARTIFACT_PATH)
        if path != ACTIVE_ARTIFACT_PATH or path.exists():
            key = (path, path.stat().st_mtime_ns)
            if _bundle_cache is not None and _bundle_key == key:
                return _bundle_cache
            loaded = joblib.load(path)
            _bundle_cache = loaded
            _bundle_key = key
            return loaded
        if _bundle_cache is None or _bundle_key is not None:
            _bundle_cache = _build_bootstrap_bundle()
            _bundle_key = None
        return _bundle_cache


def ensure_registered_active_model(bundle: dict[str, Any] | None = None) -> tuple[int, str, str]:
    """Ensure SQLite ``model_versions`` & ``model_metrics`` match the active model artifact."""
    bundle = load_active_bundle() if bundle is None else bundle
    version = str(bundle["model_version"])
    name = str(bundle.get("model_name", "baseline"))
    schema_ver = str(bundle.get("feature_schema_version", FEATURE_SCHEMA_VERSION))
    now = utc_now()

    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, status FROM model_versions WHERE version = ?",
            (version,),
        ).fetchone()

        if row is None and COMPARISON_JSON_PATH.exists():
            # Seed full comparison metrics from the committed JSON report into this DB!
            report = json.loads(COMPARISON_JSON_PATH.read_text(encoding="utf-8"))
            conn.execute("UPDATE model_versions SET status = 'previous' WHERE status = 'active'")
            for exp in report.get("experiments", []):
                if exp.get("version") == "naive-up-v1":
                    continue
                st = "active" if exp["version"] == report["selected_active_version"] else "candidate"
                conn.execute(
                    """
                    INSERT OR IGNORE INTO model_versions
                        (name, version, status, artifact_path, feature_schema_version,
                         training_period_start, training_period_end, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        exp["name"],
                        exp["version"],
                        st,
                        "ml/artifacts/active_model.joblib" if st == "active" else f"ml/evaluation/{exp['version']}",
                        report.get("feature_schema_version", schema_ver),
                        report["splits"]["train"]["start"],
                        report["splits"]["train"]["end"],
                        now,
                    ),
                )
                mv = conn.execute(
                    "SELECT id FROM model_versions WHERE version = ?", (exp["version"],)
                ).fetchone()
                if mv:
                    mv_id = int(mv["id"])
                    existing_m = conn.execute(
                        "SELECT 1 FROM model_metrics WHERE model_version_id = ? LIMIT 1", (mv_id,)
                    ).fetchone()
                    if existing_m is None:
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
            row = conn.execute(
                "SELECT id, status FROM model_versions WHERE version = ?", (version,)
            ).fetchone()

        if row is None:
            conn.execute("UPDATE model_versions SET status = 'previous' WHERE status = 'active'")
            cursor = conn.execute(
                """
                INSERT INTO model_versions
                    (name, version, status, artifact_path, feature_schema_version,
                     training_period_start, training_period_end, created_at)
                VALUES (?, ?, 'active', 'ml/artifacts/active_model.joblib', ?, ?, ?, ?)
                """,
                (
                    name,
                    version,
                    schema_ver,
                    bundle.get("train_start"),
                    bundle.get("train_end"),
                    now,
                ),
            )
            return int(cursor.lastrowid), version, name

        if row["status"] != "active":
            conn.execute("UPDATE model_versions SET status = 'previous' WHERE status = 'active'")
            conn.execute("UPDATE model_versions SET status = 'active' WHERE id = ?", (row["id"],))
        return int(row["id"]), version, name


def predict_direction(feature_snapshot: dict[str, float]) -> PredictionScore:
    bundle = load_active_bundle()
    mv_id, version, name = ensure_registered_active_model(bundle)
    columns: list[str] = list(bundle.get("feature_columns", MODEL_FEATURE_COLUMNS))
    x_vec = np.array([[float(feature_snapshot[col]) for col in columns]], dtype=float)
    estimator = bundle["estimator"]

    prob_up = float(estimator.predict_proba(x_vec)[0, 1])
    prob_up = max(0.0, min(1.0, round(prob_up, 4)))
    pred_int = 1 if prob_up >= 0.5 else 0
    direction = "UP" if pred_int == 1 else "DOWN"
    calibrated = bool(bundle.get("calibrated", False))

    return PredictionScore(
        direction=direction,
        predicted_direction=pred_int,
        probability_up=prob_up,
        confidence_tier=classify_confidence(prob_up),
        calibrated=calibrated,
        model_version=version,
        model_name=name,
        model_version_id=mv_id,
        feature_schema_version=str(bundle.get("feature_schema_version", FEATURE_SCHEMA_VERSION)),
        model_score_label=(
            "Calibrated probability estimate"
            if calibrated
            else "Uncalibrated model probability estimate"
        ),
    )


_FEATURE_LABELS = {
    "return_1d": "1-session return",
    "return_5d": "5-session return",
    "momentum_10d": "10-session momentum",
    "close_to_sma_10": "Price vs 10-session average",
    "close_to_sma_20": "Price vs 20-session average",
    "close_to_sma_50": "Price vs 50-session average",
    "ema_spread_ratio": "EMA spread",
    "rsi_14_scaled": "RSI (14)",
    "macd_ratio": "MACD",
    "macd_hist_ratio": "MACD histogram",
    "volatility_20d": "20-session volatility",
    "bb_width_20d": "Bollinger band width",
    "bb_position": "Bollinger band position",
    "volume_change_1d": "1-session volume change",
    "volume_ratio_20d": "20-session volume ratio",
}


def explain_direction(feature_snapshot: dict[str, float], expected_version: str | None = None) -> dict[str, Any] | None:
    """Return native Tree SHAP contributions for the active XGBoost binary model.

    Values are additive in log-odds space. They explain the model score, not
    causation, and must not be interpreted as probability-point changes.
    """
    bundle = load_active_bundle()
    if expected_version is not None and bundle["model_version"] != expected_version:
        return None
    estimator = bundle["estimator"]
    if not hasattr(estimator, "get_booster"):
        return None
    columns: list[str] = list(bundle.get("feature_columns", MODEL_FEATURE_COLUMNS))
    x_vec = np.array([[float(feature_snapshot[col]) for col in columns]], dtype=float)
    if not np.isfinite(x_vec).all():
        return None
    try:
        import xgboost as xgb
    except ImportError:
        return None
    try:
        contributions = estimator.get_booster().predict(
            xgb.DMatrix(x_vec), pred_contribs=True, validate_features=False
        )[0]
    except (AttributeError, ValueError, xgb.core.XGBoostError):
        return None
    if len(contributions) != len(columns) + 1 or not np.isfinite(contributions).all():
        return None
    drivers = sorted(
        (
            {
                "feature": feature,
                "label": _FEATURE_LABELS.get(feature, feature.replace("_", " ").capitalize()),
                "contribution": round(float(value), 4),
            }
            for feature, value in zip(columns, contributions[:-1])
        ),
        key=lambda driver: abs(driver["contribution"]),
        reverse=True,
    )[:5]
    return {
        "available": True,
        "model_version": str(bundle["model_version"]),
        "unit": "log_odds",
        "method": "xgboost_tree_shap",
        "drivers": drivers,
    }
