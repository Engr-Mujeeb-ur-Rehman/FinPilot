"""SEntFiN release checks. The real-model smoke test uses local files only."""
import hashlib
import json
import os
from pathlib import Path

import pytest

from app.services import sentfin, sentiment

ROOT = Path(__file__).resolve().parents[2]
REPORT = json.loads((ROOT / "ml/evaluation/sentfin_v1/evaluation.json").read_text())


def test_release_matches_evaluation():
    blob = sentfin.HEAD_FILE.read_bytes()
    assert hashlib.sha256(blob).hexdigest() == sentfin.HEAD_SHA256 == REPORT["head_sha256"]
    head = json.loads(blob)
    assert head["revision"] == REPORT["model_revision"] == sentiment.FINBERT_REVISION
    assert head["labels"] == REPORT["labels"] == sentfin.LABELS
    assert head["version"] == sentfin.VERSION
    assert [len(row) for row in head["weight"]] == [1536] * 3
    assert len(head["bias"]) == 3
    for key in ("accuracy", "macro_f1"):
        assert REPORT["candidate"][key] > REPORT["baseline"][key]


def test_invalid_setting_disables_sentiment(monkeypatch):
    monkeypatch.setattr(sentiment, "_SENTIMENT_MODEL", "bad-value")
    with pytest.raises(sentiment.SentimentUnavailableError, match="Invalid"):
        sentiment._load_finbert()


def test_corrupt_head_rejected(monkeypatch, tmp_path):
    pytest.importorskip("torch")
    broken = tmp_path / "head.json"
    broken.write_bytes(b"{}")
    monkeypatch.setattr(sentfin, "HEAD_FILE", broken)
    with pytest.raises(ValueError, match="checksum"):
        sentfin.SentfinClassifier(None, sentiment.FINBERT_REVISION)


def test_colab_cpu_parity_and_cache(monkeypatch):
    path = Path(os.getenv("FINPILOT_FINBERT_DIR", str(sentiment.MODEL_DIR)))
    if not (path / "model.safetensors").is_file():
        pytest.skip("Install the approved local FinBERT snapshot for parity testing")
    pytest.importorskip("transformers")
    torch = pytest.importorskip("torch")
    monkeypatch.setattr(sentiment, "_SENTIMENT_MODEL", sentfin.VERSION)
    monkeypatch.setattr(sentiment, "_USE_SENTFIN", True)
    monkeypatch.setattr(sentiment, "_MODEL_REVISION", sentfin.HEAD_SHA256)
    monkeypatch.setattr(sentiment, "_model_bundle", None)
    monkeypatch.setattr(sentiment, "_inference_cache", {})
    actual = sentiment.classify_finbert(REPORT["example"])
    got = torch.tensor([[row[k] for k in sentfin.LABELS] for row in actual])
    torch.testing.assert_close(got, torch.tensor(REPORT["reference"]), atol=1e-4, rtol=1e-4)
    assert len(sentiment._inference_cache) == 3
    assert sentiment.classify_finbert(REPORT["example"]) == actual
