# P1 Baseline Model Comparison Report

- **Generated at:** `2026-12-05T00:59:04.383059+00:00`
- **Ticker universe:** `AAPL, AMZN, GOOGL, JPM, META, MSFT, NVDA, V`
- **Feature schema:** `p1-tech-v1` (15 features)
- **Price policy:** `yfinance` daily completed bars (`auto_adjust=True`)
- **Target:** UP when the next expected NYSE session close is higher; otherwise non-UP (flat or down).
- **Chronological splits:** Train `2025-02-19 → 2026-05-20` (2520 rows) | Validation `2026-05-21 → 2026-08-27` (544 rows) | Untouched Test `2026-08-28 → 2026-12-03` (544 rows)
- **Selected active model (by validation score):** `xgb-p1-v1` (XGBoost)

## Untouched Chronological Test-Set Metrics

| Experiment | Version | Accuracy | Precision | Recall | F1 | ROC-AUC | Cost-Aware Backtest | Max Drawdown |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| E0 — Naive Always-UP Benchmark | `naive-up-v1` | 0.4816 | 0.4816 | 1.0000 | 0.6501 | 0.5000 | -12.61% | 17.88% |
| E1 — Logistic Regression | `logreg-p1-v1` | 0.4430 | 0.4337 | 0.5115 | 0.4694 | 0.4398 | -21.96% | 25.69% |
| E2 — Random Forest | `rf-p1-v1` | 0.5147 | 0.4963 | 0.5115 | 0.5038 | 0.4931 | -4.92% | 19.99% |
| E3 — XGBoost | `xgb-p1-v1` | 0.4945 | 0.4807 | 0.6183 | 0.5409 | 0.5002 | -8.74% | 16.65% |

## Per-Ticker Test Accuracy (Selected Active Model)

| Ticker | Test Samples | Test Accuracy | Positive Rate |
|---|---:|---:|---:|
| `AAPL` | 68 | 0.5294 | 0.4706 |
| `AMZN` | 68 | 0.4559 | 0.4706 |
| `GOOGL` | 68 | 0.4706 | 0.5000 |
| `JPM` | 68 | 0.4412 | 0.5000 |
| `META` | 68 | 0.6029 | 0.4706 |
| `MSFT` | 68 | 0.4853 | 0.4559 |
| `NVDA` | 68 | 0.4559 | 0.4265 |
| `V` | 68 | 0.5147 | 0.5588 |

## Honest Interpretation Notes

- Daily equity direction has a low signal-to-noise ratio; near-50% accuracy is normal and reported without cherry-picking.
- Probabilities are **uncalibrated** model scores (`calibrated: false`) and must not be presented as guaranteed win rates.
- The saved validation selection scores and training code use XGBoost walk-forward CV scoring of `0.50 * ROC-AUC + 0.50 * F1`; final candidate selection uses `0.55 * ROC-AUC + 0.45 * F1`, plus `0.05` when both classes are predicted or `-0.10` otherwise. The held-out test set was not used for model selection.
- The reported backtest returns are from the previous cost calculation, which scaled fees by active ticker fraction while treating active signals as fully invested. Treat those returns as superseded; no corrected backtest has been run because this audit did not retrain.
