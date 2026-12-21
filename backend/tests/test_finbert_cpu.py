"""Checks for the pinned low-memory FinBERT path. No remote downloads."""

import os
from pathlib import Path

import pytest

from app.services import sentiment


def test_invalid_engine_does_not_load_torch(monkeypatch):
    monkeypatch.setenv("FINPILOT_FINBERT_ENGINE", "invalid")
    monkeypatch.setattr(sentiment, "_USE_SENTFIN", False)
    monkeypatch.setattr(sentiment, "_model_bundle", None)
    with pytest.raises(sentiment.SentimentUnavailableError, match="engine"):
        sentiment._load_finbert()


def test_cpu_probabilities_and_isolation(monkeypatch):
    path = Path(os.getenv("FINPILOT_FINBERT_DIR", str(sentiment.MODEL_DIR)))
    if not (path / "model.safetensors").is_file():
        pytest.skip("Approved FinBERT snapshot is optional")
    pytest.importorskip("safetensors")
    pytest.importorskip("tokenizers")
    monkeypatch.delenv("FINPILOT_FINBERT_ENGINE", raising=False)
    monkeypatch.setattr(sentiment, "_USE_SENTFIN", False)
    monkeypatch.setattr(sentiment, "_model_bundle", None)
    monkeypatch.setattr(sentiment, "_inference_cache", {})
    headline = "Company reports severe losses and cuts outlook after a sharp decline in sales"
    # Reference from the original pinned float32 Hugging Face classifier.
    expected = {"positive": 0.01044547, "negative": 0.97245526, "neutral": 0.01709926}
    texts = [headline, "Revenue rose.", "market " * 520, headline]
    rows = sentiment.classify_finbert(texts)
    assert rows[0] == pytest.approx(expected, abs=1e-5)
    assert rows[-1] == pytest.approx(expected, abs=1e-5)
    assert len(rows) == len(texts)
    assert all(sum(row.values()) == pytest.approx(1) for row in rows)
    assert sentiment.classify_finbert([headline])[0] == rows[-1]
