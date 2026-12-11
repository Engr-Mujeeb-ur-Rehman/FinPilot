# Financial PhraseBank sentiment training

Use the [Sentiment Analysis for Financial News dataset on Kaggle](https://www.kaggle.com/datasets/ankurzing/sentiment-analysis-for-financial-news), a copy of Financial PhraseBank. The [upstream dataset card](https://huggingface.co/datasets/takala/financial_phrasebank) identifies the original Financial PhraseBank license as CC BY-NC-SA 3.0. Verify the exact Kaggle version's terms before redistributing data or a derivative model. Keep downloaded data under `ml/datasets/`, which is ignored by Git.

The dataset contains labeled financial sentences but no dependable ticker association or publication timestamp. It supports **headline sentiment classification only**. It must not be joined to historical stock prices, used as a backtest feature, or presented as evidence that sentiment improves price prediction.

With Kaggle access configured, download the CSV using the [official Kaggle CLI](https://github.com/Kaggle/kaggle-cli/blob/main/docs/datasets.md), then run:

```powershell
kaggle datasets download ankurzing/sentiment-analysis-for-financial-news -p ml/datasets --unzip
python ml/training/train_kaggle_sentiment.py ml/datasets/all-data.csv
```

Check the downloaded filename before training. The script accepts `Sentence`/`Text` and `Sentiment`/`Label` columns. It writes `ml/evaluation/sentiment_baseline.json` and, if validation macro F1 beats the majority baseline, `ml/artifacts/sentiment_baseline.joblib`. Both remain separate from the active stock-direction artifact. It records the dataset SHA-256, deduplicates sentence text before splitting, and evaluates an untouched test partition once.

On 2026-12-11, Kaggle API requests from this workspace returned 404 or timed out, and no Kaggle credentials were configured. The same original Financial PhraseBank corpus was obtained from the [upstream dataset repository](https://huggingface.co/datasets/takala/financial_phrasebank/tree/main/data) as `FinancialPhraseBank-v1.0.zip`. The trainer accepts that ZIP directly and records its SHA-256. This run is **upstream sourced, not Kaggle downloaded**. The ZIP and trained artifact stay in Git-ignored directories.

The upstream 50% agreement set contained 4,846 records. After removing exact duplicate or conflicting sentences, 4,836 were used. Stratified splits contained 3,385 training, 725 validation, and 726 untouched test sentences. The TF-IDF/logistic regression classifier beat the majority baseline on validation macro F1 (0.687 vs 0.249) and achieved **0.739 test macro F1** and **0.763 test accuracy**. The report is [sentiment_baseline.json](../ml/evaluation/sentiment_baseline.json). This result measures sentence classification only. The model is not connected to live stock analysis because this corpus has no dependable ticker or publication time.

The existing stock-direction retraining stopped when the market-data provider returned no completed AAPL history. Its active artifact and previous evaluation remain unchanged.
