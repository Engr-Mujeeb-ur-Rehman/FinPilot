from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from app.services.feature_engineering import MODEL_FEATURE_COLUMNS
from ml.training.train_baselines import (
    _date_grouped_time_series_splits,
    _evaluate_split,
    _final_validation_selection_score,
)


def test_walk_forward_splits_keep_same_date_tickers_together():
    sessions = pd.Series(
        [
            session
            for session in pd.date_range("2026-01-05", periods=12, freq="B")
            for _ in range(3)
        ]
    )

    for train_indices, validation_indices in _date_grouped_time_series_splits(sessions):
        train_dates = set(sessions.iloc[train_indices])
        validation_dates = set(sessions.iloc[validation_indices])
        assert train_dates.isdisjoint(validation_dates)
        assert max(train_dates) < min(validation_dates)
        for date in validation_dates:
            assert int((sessions.iloc[validation_indices] == date).sum()) == int(
                (sessions == date).sum()
            )


def test_final_validation_score_uses_documented_class_guard():
    assert _final_validation_selection_score(0.5, 0.5, True) == pytest.approx(0.55)
    assert _final_validation_selection_score(0.5, 0.5, False) == pytest.approx(0.4)


def test_backtest_charges_round_trip_cost_on_active_portfolio():
    class FixedProbabilityEstimator:
        def predict_proba(self, features: np.ndarray) -> np.ndarray:
            return np.array([[0.1, 0.9], [0.9, 0.1]])

    split = pd.DataFrame(
        np.zeros((2, len(MODEL_FEATURE_COLUMNS))),
        columns=list(MODEL_FEATURE_COLUMNS),
    )
    split["session"] = ["2026-01-05", "2026-01-05"]
    split["ticker"] = ["AAPL", "MSFT"]
    split["target_up"] = [1, 0]
    split["next_return"] = [0.02, 0.10]

    result = _evaluate_split(FixedProbabilityEstimator(), split)

    assert result["backtest_return"] == pytest.approx(0.019)
