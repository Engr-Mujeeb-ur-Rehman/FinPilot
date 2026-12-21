# Data Feasibility & ML Training Plan — P0

**Status:** planned tests only; none of the model accuracy or data-source assumptions has been empirically verified for FinPilot yet.

## 1. Prediction task

- Universe for student MVP: start with a small set of US-listed symbols (e.g., AAPL, MSFT, NVDA, GOOGL, AMZN). Confirm whether ticker adjustments, corporate actions and trading calendars can be handled consistently.
- Granularity: **daily completed trading-session bars**, not intraday ticks.
- Features at session `t`: only information available at or before the last **completed** close of `t`.
- Label for session `t`: `y_t = 1` if comparable closing price at the **next expected NYSE session** `t+1` is greater than at `t`; otherwise `0` (flat or down). Rows spanning a missing expected session are excluded.
- Predictions are statements about **direction**, not exact prices or guaranteed returns.
- Use adjusted comparable close consistently (train and serve) and document corporate-action handling. Decide on `auto_adjust` explicitly and never mix unadjusted training with adjusted inference.

## 2. Data feasibility checks (P0 proof, not yet run)

| Check | Procedure | Pass if |
|---|---|---|
| DF-01 | Download a year's daily bars for a known ticker using yfinance | nonempty OHLCV with ordered sessions |
| DF-02 | Request intentionally invalid ticker | explicit empty/error response, not crash |
| DF-03 | Confirm adjusted/raw-price policy | training and inference use same convention |
| DF-04 | Run 2 identical downloads | expected data with meaningful cache/logging |
| DF-05 | Simulate no internet | app displays unavailable/cached/sample state |
| DF-06 | Check available news sources | trustworthy timestamps, reuse permissions, coverage |
| DF-07 | Compare laptop/phone time zone assumptions | date semantics stable for completed bars |
| DF-08 | Inspect data license/provider terms | allowed student/demo use; no forbidden redistribution |

**Do not mark any check as passing without real output and logs.** First implementation will put actual findings in `docs/data-feasibility-results.md`.

## 3. Market-data feature contract

| Group | Proposed features | Lookback |
|---|---|---|
| Prices | 1d and 5d percentage return | prior bars only |
| Trend | SMA 10/20/50, EMA 12/26, price/SMA distance | 10–50 |
| Momentum | RSI 14, MACD 12/26/9 | 14–35+ |
| Volatility | 20-day rolling return standard deviation, Bollinger band width | 20 |
| Volume | volume percent change, 20-session ratio | 20 |
| Market context (optional) | broad-market completed-session returns/volatility | consistent sessions |
| News sentiment (P2) | dated headline count, aggregated FinBERT positive/negative signals | point-in-time only |

- Fill missing leading rolling windows by **dropping unavailable training rows**, not future-fill.
- Retain consistent feature names/order, data types, scaler configuration and `feature_schema_version`.
- Compute normalized technical ratios where useful so different-priced stocks can share a model.

## 4. Data layout and provenance

```text
data/raw/                 # downloaded local datasets (ignored by Git)
data/processed/           # features + labels (ignored by Git)
data/sample/              # tiny non-sensitive fixtures allowed in Git
ml/datasets/              # model-specific training manifests only
ml/notebooks/             # training/evaluation exploration
ml/artifacts/             # trusted saved model files (ignored by Git)
ml/evaluation/            # reproducible metrics/plots (small reports only)
```

Record for each run: ticker universe, date interval, timezone/exchange, provider and fetch date, adjusted/unadjusted policy, missing-data decisions, package versions, feature schema/hash and dataset checksum.

## 5. Baseline experiment plan

**Experiment E0:** naive majority-class / always-UP benchmark.  
**E1:** Logistic Regression (scaling fitted on training fold only).  
**E2:** Random Forest.  
**E3:** XGBoost.  
**E4 (P2):** technical + time-aligned FinBERT features **only if** properly dated historical news is available.

### Walk-forward validation

1. Collect historical bars and labels; remove samples with an unknown next-session label.
2. Split **chronologically by date**, never random shuffle. With multiple stocks, keep the same dates in the same fold across symbols.
3. Reserve final late-date test set untouched during development.
4. Inside training data use walk-forward/expanding splits for hyperparameter search.
5. Fit imputers/scalers/feature selectors on each training fold only.
6. If news or overlapping horizon inputs are used, purge/embargo affected fold-boundary rows as appropriate.
7. Calibrate probability on separate validation data if sufficient observations; otherwise show uncalibrated model score.
8. Compare all models against E0 on the same observations.
9. Report performance by ticker and by date regime; do not cherry-pick one successful stock.

### Metrics

- Classification: accuracy, precision, recall, F1, confusion matrix, ROC-AUC when valid, class balance, probability calibration/Brier score when applicable.
- Stability: results per ticker, year/window and regime; confidence intervals if feasible.
- Educational backtest: cumulative return, volatility, Sharpe, max drawdown, turnover, transaction fee/slippage assumption and buy-and-hold benchmark.
- Report *negative results* and cases where the model does not beat the baseline.

## 6. Leakage traps to avoid

- `shift(-1)` is legal **only** when constructing a target, never inside inference features.
- The latest bar can be unfinished during an active market session; use completed bars.
- No random train/test split for time-ordered observations.
- No future news text, sentiment labels, earnings releases or revised macro figures in past features.
- Never build FAISS 'historical successes' from cases with unresolved target dates.
- Avoid reusing test-period outcomes in retraining and then reporting on the same untouched test.

## 7. News and FinBERT plan (P2)

- Start with downloaded and **permissibly usable** financial-headline dataset for demo; validate publication timestamps and company/ticker association.
- Run pretrained local FinBERT for sentiment classification (positive/neutral/negative), optionally cache inference outputs.
- If dataset lacks accurate historical publication dates/tickers, do not merge it into historical next-day price training as if it were point-in-time data.
- If no reliable dated news is available, run **technical-only** training and display an independent sample sentiment demo labeled clearly; sentiment is not mandatory for P1.
- Do not fine-tune transformer from scratch for first course MVP; CPU/Colab free-tier usage subject to availability.

## 8. Portfolio math and test plan

- Align returns on overlapping completed trading sessions; sample size must be enough for stable calculations.
- Use `r = pct_change(close)`, covariance matrix `Σ`, weights `w`, and `volatility = sqrt(w^T Σ w)` (multiply by `sqrt(252)` only when using daily return covariance and **clearly label** annualization).
- Define policy: long-only weights `w_i >= 0`, `sum(w)=1`, optional per-stock maximum, no leverage.
- Baseline optimizer: minimize estimated portfolio variance with SciPy; do not feed next-day classifier score into a mathematically unvalidated expected-return estimate.
- Test known two-stock cases, symmetric covariance, impossible max-weight settings, single asset, missing data.

## 9. Adaptive learning design (P3)

- Store **model-produced** `as_of`, close, target session, feature snapshot, probability, version. Keep them immutable.
- Label once the subsequent completed session is available, using the same pricing convention.

- ## 10. Understanding the ML Pipeline

The machine-learning workflow is designed to use historical stock-market data to predict the direction of the next available trading session.

### Pipeline stages

1. **Data collection:** Historical daily stock data is collected from the selected data provider.
2. **Preprocessing:** The data is checked and prepared for feature calculation.
3. **Feature engineering:** Technical indicators such as RSI, moving averages, MACD, and volatility measures are used as model inputs.
4. **Target generation:** The target represents whether the next available trading session's closing price is higher than the current session's closing price.
5. **Model training:** Baseline and machine-learning models are compared.
6. **Evaluation:** Models are evaluated using chronological validation and classification metrics.
7. **Prediction:** The trained model can generate a directional prediction using the required input features.

### Important evaluation considerations

- Training and testing data should be separated chronologically.
- Future information must not be included in historical input features.
- Scalers and preprocessing steps must be fitted using training data only.
- Model performance should be compared against a simple baseline.
- Results should be reported honestly, including cases where a model does not outperform the baseline.

This workflow helps maintain consistency and reduces the risk of data leakage during model development.
- Trigger candidate training after **configurable** minimum new labeled observations and/or performance warning; 30 days is an example, not universal threshold.
- Candidate must be tested on newer *held-out* chronological windows, compared to current model on the **same** samples and strategy assumptions.
- Define objective promotion criteria before running candidates; archive all versions and allow rollback.
- FAISS historical retrieval is a **memory feature**; it does not update model parameters or prove improved predictive accuracy.

## 10. Responsibility split

- **Developer A:** data validity and feature group A (returns/SMA/RSI), E0/E1/E2, portfolio correlation tests.
- **Developer B:** feature group B (EMA/MACD/volatility/volume), E3 XGBoost, model registry and version checks.
- **Together:** inspect datasets, approve target semantics, compare metrics, replicate a notebook and sign data-feasibility results.

## 11. Required evidence before moving from P0 to P1 ML implementation

- Checklist DF-01..DF-08 written, with unknowns honestly flagged.
- Target, adjustment convention and trading-session calendar chosen.
- Feature manifest fields and validation split approach agreed.
- Baseline success means **reproducibility and correct evaluation**, not a promised accuracy percentage.
