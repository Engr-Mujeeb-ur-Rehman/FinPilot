# FinPilot Model Card — P1 Technical Baseline (`xgb-p1-v1`)

**Status:** ACTIVE (P1 Technical Baseline — evaluated chronologically without leakage)

| Field | Value |
|---|---|
| Model name/version | `XGBoost` / `xgb-p1-v1` (selected on validation split over `logreg-p1-v1` and `rf-p1-v1`) |
| Algorithm | Gradient-boosted decision trees (`xgboost.XGBClassifier`, `TimeSeriesSplit(n_splits=4)` walk-forward tuning on train) |
| Training data sources and allowed uses | Yahoo Finance daily OHLCV via `yfinance` for educational research/demo only; raw OHLCV and binary `.joblib` artifacts are excluded from Git |
| Ticker universe | `AAPL, AMZN, GOOGL, JPM, META, MSFT, NVDA, V` (`3,608` clean labeled rows) |
| Training date window | `2025-02-19` → `2026-05-20` (`2,520` rows) |
| Validation date window | `2026-05-21` → `2026-08-27` (`544` rows) |
| Held-out test window | `2026-08-28` → `2026-12-03` (`544` rows, untouched during selection) |
| As-of / target session policy | Completed US daily bars (`America/New_York` post-close check); `target_session` skips weekends and NYSE holidays (`D-03`) |
| Price-adjustment policy | `auto_adjust=True` consistently in training, evaluation, and inference (`D-02`) |
| Feature schema version / ordered names | `p1-tech-v1` (15 features): `return_1d`, `return_5d`, `momentum_10d`, `close_to_sma_10`, `close_to_sma_20`, `close_to_sma_50`, `ema_spread_ratio`, `rsi_14_scaled`, `macd_ratio`, `macd_hist_ratio`, `volatility_20d`, `bb_width_20d`, `bb_position`, `volume_change_1d`, `volume_ratio_20d` |
| Target semantics | Binary UP vs non-UP: next expected NYSE session adjusted close must be greater; flat and down both map to class 0. |
| Data cleaning and missingness | Leading 54-bar warm-up rows and final unlabeled tail session dropped; series with `< 55` bars rejected (`400 INSUFFICIENT_HISTORY`) |
| Class balance (test split) | `48.16%` UP (`1`), `51.84%` DOWN/FLAT (`0`) |
| Naive E0 benchmark (`naive-up-v1`) | Test Accuracy `0.4816`, F1 `0.6501`, ROC-AUC `0.5000`, Backtest `-12.61%`, Max DD `17.88%` |
| Candidate comparison (test split) | `logreg-p1-v1`: Acc `0.4430`, F1 `0.4694`, AUC `0.4398` · `rf-p1-v1`: Acc `0.5147`, F1 `0.5038`, AUC `0.4931` · `xgb-p1-v1`: Acc `0.4945`, F1 `0.5409`, AUC `0.5002`, Max DD `16.65%` |
| Calibration | Uncalibrated (`calibrated: false`); surfaced in UI & API as `"Uncalibrated model probability estimate"` |
| Backtest fees/slippage assumptions | `10 bps` (`0.10%`) round-trip cost per active session; invest equally across UP signals for one session, hold cash when none |
| Model limitations and failure conditions | Daily equity returns exhibit low signal-to-noise ratio (~50% accuracy regime-dependent); sudden macro/earnings shocks and intraday gaps are unobserved by technical-only daily bars |
| Approved status | `active` (`xgb-p1-v1`); `rf-p1-v1` and `logreg-p1-v1` retained as `candidate` benchmarks in `model_versions` |
| Reviewer & date | Solo developer review · `2026-12-04` (full report in [ml/evaluation/p1_baseline_report.md](../ml/evaluation/p1_baseline_report.md)) |

**Safety note:** Market predictions can fail or become obsolete. No guarantee of profit or investment suitability. Model outputs should not be portrayed as regulated investment advice.

**Backtest caveat:** The existing report’s backtest returns used inconsistent active-position cost scaling and are superseded. The corrected accounting is implemented in the training evaluator but has not been rerun; do not rely on the historical backtest return until a future evaluation is approved.
