import numpy as np
import pandas as pd
import pytest
import joblib
from sklearn.dummy import DummyClassifier

from app.ml.candidate import evaluate_candidate
from app.ml import lifecycle, predictor
from app.services.feature_engineering import FEATURE_SCHEMA_VERSION, MODEL_FEATURE_COLUMNS


def test_challenger_uses_fresh_shared_holdout_and_purges_crossing_labels():
    days = pd.date_range("2025-01-01", periods=100)
    labels = np.arange(400) % 2
    rows = pd.DataFrame({column: labels.astype(float) for column in MODEL_FEATURE_COLUMNS})
    rows["ticker"] = np.tile(["AAPL", "MSFT", "NVDA", "GOOG"], 100)
    rows["session"] = days.repeat(4)
    rows["target_session"] = rows["session"] + pd.Timedelta(days=1)
    rows["target_up"] = labels
    rows["next_return"] = np.where(labels == 1, 0.01, -0.01)
    active = {
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "feature_columns": list(MODEL_FEATURE_COLUMNS),
        "model_version": "active-test",
        "train_end": "2025-01-20",
        "estimator": DummyClassifier(strategy="prior").fit(np.zeros((400, 15)), labels),
    }
    report, _ = evaluate_candidate(rows, active, "2025-03-01")
    assert report["training_rows"] == 232
    assert report["holdout_rows"] == 164
    assert report["training_target_end"] < report["holdout_start"]
    assert report["status"] == "candidate"
    with pytest.raises(ValueError, match="training end"):
        evaluate_candidate(rows, active, "2025-01-20")


def test_release_workflow_rejects_stale_and_failed_candidates_and_rolls_back(client, tmp_path, monkeypatch):
    root = tmp_path / "releases"
    legacy = tmp_path / "active.joblib"
    baseline = predictor._build_bootstrap_bundle()
    joblib.dump(baseline, legacy)
    monkeypatch.setattr(predictor, "RELEASE_DIR", root)
    monkeypatch.setattr(predictor, "ACTIVE_ARTIFACT_PATH", legacy)
    monkeypatch.setattr("app.api.routes.RELEASE_DIR", root)
    original = legacy.read_bytes()

    def save(version, status, start, end):
        return lifecycle.save_candidate(root, {
            "active_version": baseline["model_version"],
            "status": status, "holdout_start": start, "holdout_end": end,
        }, {**baseline, "model_version": version})

    rejected = save("failed-test", "rejected", "2025-01-01", "2025-02-01")
    with pytest.raises(ValueError, match="passed"):
        lifecycle.change_release(root, legacy, candidate_id=rejected["id"], reason="Review")
    with pytest.raises(ValueError, match="prior candidate evaluations"):
        save("reused-test", "candidate", "2025-02-01", "2025-03-01")
    passed = save("challenger-test", "candidate", "2025-02-02", "2025-03-01")
    next_candidate = save("stale-test", "candidate", "2025-03-02", "2025-04-01")
    assert client.get("/api/v1/models/status").json()["active_model_version"] == baseline["model_version"]

    lifecycle.change_release(root, legacy, candidate_id=passed["id"], reason="Passed review")
    status = client.get("/api/v1/models/status").json()
    assert status["active_model_version"] == "challenger-test"
    assert status["monitoring"]["previous_version"] == baseline["model_version"]
    with pytest.raises(ValueError, match="different active model"):
        lifecycle.change_release(root, legacy, candidate_id=next_candidate["id"], reason="Stale review")

    lifecycle.change_release(root, legacy, candidate_id=None, reason="Exercise rollback")
    status = client.get("/api/v1/models/status").json()
    assert status["active_model_version"] == baseline["model_version"]
    assert status["monitoring"]["previous_version"] == "challenger-test"
    assert lifecycle.read_release(root)["history"][0]["action"] == "rollback"
    assert legacy.read_bytes() == original
