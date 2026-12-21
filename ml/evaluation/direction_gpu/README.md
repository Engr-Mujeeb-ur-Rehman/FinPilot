# FinPilot · Can a longer price history improve next-session direction?

**Keep the live XGBoost model.** A CPU replication of the T4-selected logistic family beat refit XGBoost by 0.43 percentage points across 492 sessions, but the paired interval includes zero. It also predicted UP 87.45% of the time. In the 10 sessions after the previously published test, both the replication and the installed model got 37 of 80 cases right. Always predicting UP got 40 right.

## What ran on the T4

![GPU validation](t4_validation.png)

Colab ran three seeds each for logistic regression and a 12-unit tanh network. The blend averaged both families' probabilities. For each seed, the training script checked epochs 3, 6, 10, 15 and 20. The selection score weighted accuracy 50%, balanced accuracy 25% and ROC-AUC 25%. Validation picked logistic regression. These selection scores do not estimate future accuracy.

The previous Colab connection expired after training, before weight transfer. [The GPU receipt](gpu_validation.json) records the reported scores and SHA-256 of the original export. [The saved weights](direction.json) are a separate PyTorch CPU replication with the same split, architecture, seeds and hyperparameters. The CPU run would have preferred the blend on its own validation scores. The study retained the original GPU choice of logistic regression. The CPU weights have a different checksum. All later-date comparisons below use this replication.

## What happened on later dates

| Feature dates | Observations | XGBoost | Always UP | Logistic | Neural net | Blend |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Jan 2, 2025 – Dec 17, 2026 | 3,936 | 51.58% refit | 51.85% | 52.01% | 51.35% | 51.58% |
| Aug 28 – Dec 3, 2026 | 544 | 49.45% installed | 48.16% | 50.92% | 52.94% | 51.65% |
| Dec 4 – Dec 17, 2026 | 80 | 46.25% installed | 50.00% | 46.25% | 42.50% | 43.75% |

The last two windows are subsets of the first. Do not add their sample counts. The long comparison refits the original XGBoost configuration on 315 sessions ending Dec 28, 2023 with the original 15 indicators. The installed estimator had already trained on part of the long period. The two shorter comparisons use the actual xgb-p1-v1 artifact. The prior test dates are already known. Choosing the neural net after viewing that window would bias the result.

![Historical comparison](history.png)

The long-period accuracy gain over refit XGBoost had a 95% paired block-bootstrap interval of −1.42 to +2.47 percentage points. The procedure resamples 3,000 sets of five-session circular blocks, keeping stocks from a session together. The study uses eight fixed stocks, retrospectively adjusted prices and one historical split. Universe selection, data revisions and changing market conditions limit generalization.

![Prior dates](previous.png)

![Fresh sessions](fresh.png)

The release screen requires at least 30 new sessions, 100 observations, ROC-AUC above 0.5 and a gain of at least 0.01, with no drop in balanced accuracy or the net-return proxy. The study also requires an accuracy gain. The proxy assigns the next close return less 0.2% when predicting UP, zero otherwise. This is a diagnostic with a same-close assumption, not an executable trading simulation. The report keeps the live estimator unchanged.

## Data and method

- Downloaded 33,537 adjusted daily bars through Dec 18, 2026 via [yfinance](https://github.com/ranaroussi/yfinance) from Yahoo Finance for AAPL, AMZN, GOOGL, JPM, META, MSFT, NVDA and V. The first bars start Jan 4, 2010 except META, which starts May 18, 2012. Raw market data is excluded from Git. Use the data source within its permitted terms.
- A positive label requires the next expected NYSE close to exceed the current close. Missing next sessions and incomplete windows were dropped. Inputs use only completed price and volume data through the feature date. The 20 features include gaps, intraday range, momentum, volatility, trading volume and weekday.
- Of 33,025 examples, 27,065 had targets before 2024. Validation included 2,008 examples with both dates in 2024. The test begins in 2025. Sixteen cross-boundary labels were excluded. Scaling uses the training partition alone. Each probability threshold is 0.5.
- [Metrics](comparison.csv) include balanced accuracy, AUC, F1, Brier score, UP share and the net proxy. [Ticker detail](by_ticker.csv) shows individual accuracy. [Report](report.json) records the CPU metrics, selection, dates, intervals and release checks.

## Reproduce

Use [Stock_Direction_T4.ipynb](../../notebooks/Stock_Direction_T4.ipynb) on a GPU runtime. The final cell exports fresh GPU weights and holdout scores. Preserve them separately from this snapshot. For the CPU workflow, start in the repository root with the backend dependencies, PyTorch and a trusted original xgb-p1-v1 in ml/artifacts/active_model.joblib. Never load untrusted joblib files.

```powershell
$study = "ml/training/direction"
$prices = "ml/datasets/direction"
python "$study/download.py" --prices $prices
python "$study/replicate.py" --prices $prices --output ml/artifacts/replica.json
python "$study/compare.py" --prices $prices --weights ml/artifacts/replica.json --output ml/artifacts/recheck
python -m pytest ml/training/direction/test_direction.py -q
```

To compare a fresh Colab export, substitute its direction.json for the replica file. Keep the data window and ticker set fixed. The backend never loads these research files. In the app, go to **Insights → Model evaluation** to switch between T4 validation and the three CPU windows.
