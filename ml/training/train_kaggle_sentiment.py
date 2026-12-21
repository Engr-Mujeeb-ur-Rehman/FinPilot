"""Train an offline financial-headline sentiment baseline from PhraseBank.

The Kaggle Financial PhraseBank export has text labels, but no trustworthy
publication times or ticker mapping. This model must not be used as a
historical stock-return feature or silently replace the price model.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import joblib
import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline

ROOT = Path(__file__).resolve().parents[2]
ARTIFACT = ROOT / "ml" / "artifacts" / "sentiment_baseline.joblib"
REPORT = ROOT / "ml" / "evaluation" / "sentiment_baseline.json"
LABELS = {"negative", "neutral", "positive"}


def _read_dataset(dataset: Path) -> pd.DataFrame:
    if dataset.suffix.lower() == ".zip":
        member = "FinancialPhraseBank-v1.0/Sentences_50Agree.txt"
        with zipfile.ZipFile(dataset) as archive:
            lines = archive.read(member).decode("latin-1").splitlines()
        records = [line.rsplit("@", 1) for line in lines]
        if any(len(record) != 2 for record in records):
            raise ValueError("Malformed Financial PhraseBank archive")
        return pd.DataFrame(records, columns=["Sentence", "Sentiment"])
    return pd.read_csv(dataset, encoding="utf-8-sig")


def train(dataset: Path, *, output_artifact: Path = ARTIFACT, output_report: Path = REPORT) -> dict:
    if not dataset.is_file():
        raise FileNotFoundError(f"Dataset not found: {dataset}")
    source_hash = hashlib.sha256(dataset.read_bytes()).hexdigest()
    frame = _read_dataset(dataset)
    columns = {str(column).strip().lower(): column for column in frame.columns}
    text_column = columns.get("sentence") or columns.get("text")
    label_column = columns.get("sentiment") or columns.get("label")
    if text_column is None or label_column is None:
        raise ValueError("Expected a Sentence/Text column and a Sentiment/Label column")
    cleaned = pd.DataFrame({
        "text": frame[text_column].fillna("").astype(str).str.strip(),
        "label": frame[label_column].fillna("").astype(str).str.strip().str.lower(),
    })
    cleaned = cleaned[cleaned["text"].str.len().ge(8) & cleaned["label"].isin(LABELS)]
    cleaned["key"] = cleaned["text"].str.casefold().str.replace(r"\s+", " ", regex=True)
    conflicts = cleaned.groupby("key")["label"].nunique()
    cleaned = cleaned[~cleaned["key"].isin(conflicts[conflicts > 1].index)]
    cleaned = cleaned.drop_duplicates("key")
    counts = cleaned["label"].value_counts()
    if set(counts.index) != LABELS or counts.min() < 12:
        raise ValueError("Need at least 12 distinct examples for each sentiment class")

    train_rows, holdout = train_test_split(cleaned, test_size=0.30, random_state=42, stratify=cleaned["label"])
    validation, test = train_test_split(holdout, test_size=0.50, random_state=42, stratify=holdout["label"])
    baseline = DummyClassifier(strategy="most_frequent").fit(train_rows[["key"]], train_rows["label"])
    model = make_pipeline(TfidfVectorizer(ngram_range=(1, 2), min_df=2, max_df=0.95, sublinear_tf=True), LogisticRegression(max_iter=1000, class_weight="balanced", random_state=42))
    model.fit(train_rows["text"], train_rows["label"])
    validation_baseline = f1_score(validation["label"], baseline.predict(validation[["key"]]), average="macro")
    validation_model = f1_score(validation["label"], model.predict(validation["text"]), average="macro")
    # The test split is evaluated after the validation-only selection gate.
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source_file": dataset.name,
        "source_sha256": source_hash,
        "purpose": "financial text sentiment classification; not stock direction prediction",
        "rows": len(cleaned),
        "class_counts": counts.to_dict(),
        "splits": {"train": len(train_rows), "validation": len(validation), "test": len(test)},
        "baseline_validation_macro_f1": validation_baseline,
        "model_validation_macro_f1": validation_model,
        "selected": validation_model > validation_baseline,
        "test_accuracy": accuracy_score(test["label"], model.predict(test["text"])),
        "test_macro_f1": f1_score(test["label"], model.predict(test["text"]), average="macro"),
        "test_baseline_macro_f1": f1_score(test["label"], baseline.predict(test[["key"]]), average="macro"),
    }
    output_report.parent.mkdir(parents=True, exist_ok=True)
    output_report.write_text(json.dumps(report, indent=2), encoding="utf-8")
    if report["selected"]:
        output_artifact.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump({"estimator": model, "labels": sorted(LABELS), "source_sha256": source_hash}, output_artifact)
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path, help="Kaggle CSV or the original Financial PhraseBank ZIP archive")
    args = parser.parse_args()
    print(json.dumps(train(args.dataset), indent=2))
