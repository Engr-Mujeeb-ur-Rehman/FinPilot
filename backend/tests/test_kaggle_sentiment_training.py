import sys
import zipfile
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from ml.training.train_kaggle_sentiment import _read_dataset, train


def test_sentiment_training_keeps_holdout_and_deduplicates(tmp_path):
    samples = []
    for i in range(36):
        samples.extend([
            {"Sentence": f"Company {i} earnings rose sharply", "Sentiment": "positive"},
            {"Sentence": f"Company {i} reported declining revenue", "Sentiment": "negative"},
            {"Sentence": f"Company {i} announced its annual meeting", "Sentiment": "neutral"},
        ])
    samples.append(samples[0].copy())
    dataset = tmp_path / "phrasebank.csv"
    pd.DataFrame(samples).to_csv(dataset, index=False)
    report = train(dataset, output_artifact=tmp_path / "model.joblib", output_report=tmp_path / "report.json")
    assert report["rows"] == 108
    assert sum(report["splits"].values()) == 108
    assert 0 <= report["test_macro_f1"] <= 1
    assert (tmp_path / "report.json").is_file()


def test_original_phrasebank_archive_parses_at_signs_in_sentence(tmp_path):
    archive_path = tmp_path / "FinancialPhraseBank-v1.0.zip"
    with zipfile.ZipFile(archive_path, "w") as archive:
        archive.writestr(
            "FinancialPhraseBank-v1.0/Sentences_50Agree.txt",
            "Share price @ noon rose.@positive\nRevenue declined.@negative\n",
        )
    frame = _read_dataset(archive_path)
    assert frame.to_dict("records") == [
        {"Sentence": "Share price @ noon rose.", "Sentiment": "positive"},
        {"Sentence": "Revenue declined.", "Sentiment": "negative"},
    ]
