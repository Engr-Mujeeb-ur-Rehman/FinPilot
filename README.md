# FinPilot

FinPilot is an academic, Android-first financial decision-support project. It combines a React Native/Expo mobile app, a FastAPI backend, and a technical stock-direction model with portfolio risk analysis and optimization.

> **This is an educational tool, not investment advice, a brokerage, or an automated trading system. Predictions and optimization results do not guarantee returns.**

## Standalone Android release (P4)

See the [Android release guide](docs/ANDROID_RELEASE.md) for the Cloudflare API, on-device models, signing and device checks. See [P4 status](docs/TODO.md) for outstanding verification. The FastAPI instructions below apply to development.

## Project progress

### Implemented

- Expo mobile app with Home, Markets, Stock Details, Portfolio, Insights, Profile, authentication, and administrator screens.
- FastAPI backend with SQLite persistence, user-isolated portfolios and predictions, authentication, role-based admin operations, and API health/status endpoints.
- Historical market-data handling, an NYSE session calendar, and a 15-feature technical pipeline.
- Technical model training/evaluation workflow and prediction serving. The currently active model is `xgb-p1-v1`.
- Portfolio analysis, diversification metrics, and constrained long-only SciPy optimization.
- **Overview → Investment risk** opens a stock's risk assessment directly, even with an empty portfolio. It uses 20-session historical loss scenarios, recent headline sentiment when available, and your proposed buy, existing position, available cash, and maximum affordable loss.
- Insights → **Historical cases** retrieves earlier resolved predictions from your own account. It uses FAISS when installed and NumPy otherwise. Enable the optional engine with `python -m pip install faiss-cpu==1.16.0`.
- XGBoost feature explanations and an offline Financial PhraseBank classifier. The latter scored 0.739 macro F1 on 726 held-out sentences. [Evaluation report](ml/evaluation/sentiment_baseline.json)

### Advanced AI status

- [Next-session stock direction study](ml/evaluation/direction_gpu/README.md) compares T4 validation and a separate CPU replication in Insights → Model evaluation. The live XGBoost estimator remains in place.

- [Optional GPU-trained SEntFiN classifier](ml/evaluation/sentfin_v1/README.md) reached 82.94% headline sentiment accuracy versus 73.04% for the original FinBERT on the same held-out examples. Enable it with FINPILOT_SENTIMENT_MODEL=sentfin-v1 before starting the backend. Stock direction is evaluated separately.

- Stock assessments automatically retrieve recent Yahoo Finance headlines for the requested symbol. FinBERT classifies up to 20 headlines from the preceding seven days on the local CPU.
- P2 is complete under the revised scope. The historical technical versus sentiment-enhanced comparison still needs a dated news archive. [Project TODO](docs/TODO.md#future-advancements)
- The technical-only model remains active and unchanged. Its existing report records **49.45% test accuracy** and **0.5002 ROC-AUC**. Recent evaluation-code corrections have not been followed by a new training run, so those metrics have not been regenerated. The old backtest results are marked superseded in the report.
- Verified on a Pixel 8 Pro over wireless ADB with automatic Yahoo Finance news, local FinBERT and no existing holdings. See [Android connection options](RUN.md).

See the [project roadmap](.planning/ROADMAP.md), [current workflow state](.planning/STATE.md), and [project TODO](docs/TODO.md) for phase details and remaining work.

## Run locally

Install Python dependencies from `backend/requirements.txt` and JavaScript dependencies from `mobile/package.json`. Then start the backend and mobile app in separate terminals:

```powershell
cd backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

```powershell
cd mobile
npm start
```

For web, run `npx expo start --web` from `mobile/`. The backend health endpoint is `http://127.0.0.1:8000/api/v1/health`. Use the computer's LAN IP for direct Wi-Fi access or `127.0.0.1` with ADB reverse forwarding. Configure the address in Server settings.

Detailed setup, demo-account, and run instructions are in [RUN.md](RUN.md).

P3 adds offline challenger evaluation, explicit promotion and rollback, and model monitoring under **Insights**. The walkthrough includes the command line workflow, test evidence, and viva preparation. [P3 model operations](RUN.md#p3-model-operations)

### Try personal investment risk

On **Overview**, enter a stock ticker and select **Assess investment risk**. The stock opens on **Your Risk**. Enter cash available after essential expenses and reserves, the proposed buy, and your maximum affordable loss. Review the existing position, which is filled from your FinPilot holdings when prices are available, and edit it to include other accounts. These amounts stay on the device for the assessment.

The percentage is the share of overlapping historical 20-session windows whose largest close-to-entry loss, scaled to the total position, exceeded your loss budget. Bearish sentiment applies a scenario stress multiplier from 1× to 1.5×. This is an educational rule rather than a fitted forecast. Positive sentiment leaves the observed losses in place. Buys above available cash show the funding shortfall. With no recent headlines, the result is labeled as history-only. A result of 0% means no observed scenarios crossed the threshold.

### Optional local FinBERT setup

From the repository root, run the following for noncommercial educational use. The pinned [FinBERT weights](https://huggingface.co/ProsusAI/finbert) are CC BY-NC-SA 4.0.

```powershell
python -m pip install -r backend/requirements-sentiment.txt
python ml/download_finbert.py
$env:OPENBLAS_NUM_THREADS = '1'
$env:OMP_NUM_THREADS = '1'
python -m uvicorn app.main:app --app-dir backend --port 8000
```

The default FinBERT engine reads the pinned float32 weights one layer at a time with NumPy. It processes at most 512 tokens per batch and keeps attention separate for each headline. On a memory-constrained PC, set `$env:OPENBLAS_NUM_THREADS='1'` and `$env:OMP_NUM_THREADS='1'` before starting one API worker. Set `FINPILOT_FINBERT_ENGINE=torch` to compare against the original Transformers implementation. The optional SEntFiN head continues to use PyTorch.

The API waits up to 20 seconds for sentiment. If it times out, the price-based assessment remains available and a refresh can use the completed inference for up to five minutes. The mobile stock analysis request allows 45 seconds for market data, features and sentiment combined. A chart timeout leaves a successful risk assessment intact.

For personal use, opening or refreshing a stock calls Yahoo Finance through yfinance with just the ticker. No API key, payment or CSV is required. FinPilot caches news per symbol for five minutes, filters by provider ticker tags, and requires a company or symbol mention for multi-stock stories. Coverage and access can vary. When the feed or model is unavailable the app explains the history-only fallback. Open **Factors → Market News & Sentiment** to review publisher links and timestamps.

Current stock risk uses news up to the request time, including news after the latest completed price session. Historical predictions never request live news. Set `FINPILOT_LIVE_NEWS=0` to disable fetching. A configured `FINPILOT_HEADLINES_CSV` takes precedence and uses the official NYSE session close as its cutoff. Unset it to resume automatic fetching.

For optional offline use, supply a UTF-8 CSV you have permission to use with columns `ticker,title,source,published_at,url` and optional `provider_id`. Provide an explicit time zone in ISO 8601 timestamps. The service loads weights from disk and displays the import's original source and publication time. For historical evaluation, run `python ml/training/compare_sentiment_models.py --help` for the required headline and OHLCV inputs.

## Verification

Run backend tests:

```powershell
cd backend
python -m pytest -q
```

Run the mobile TypeScript check:

```powershell
cd mobile
npm run typecheck
```

Backend tests cover candidate rejection, promotion, rollback, news filtering and historical cutoffs. TypeScript and the Expo web build passed. The exported app connected to an isolated local API and displayed the active model, holdout results, and empty candidate and outcome states. Earlier checks also covered local FinBERT inference, FAISS retrieval, and the personal risk calculation.

## Repository map

| Path | Contents |
| --- | --- |
| [`backend/`](backend/) | FastAPI application, services, SQLite layer, and tests |
| [`mobile/`](mobile/) | Expo/React Native app |
| [`ml/training/`](ml/training/) | Technical-model training and evaluation code |
| [`ml/evaluation/`](ml/evaluation/) | Baseline report and comparison results |
| [`data/`](data/) | Sample data and local runtime data; private/generated data is not committed |
| [`docs/`](docs/) | Requirements, architecture, API, data/ML, testing, and model documentation |
| [`.planning/`](.planning/) | Roadmap, phase plans, decisions, and workflow state |

## Key documentation

- [Project proposal](docs/PROJECT_PROPOSAL.md)
- [Run instructions](RUN.md)
- [API contracts](docs/api-contracts.md)
- [Data and ML approach](docs/data-and-ml.md)
- [Model card](docs/model-card.md)
- [Baseline evaluation report](ml/evaluation/p1_baseline_report.md)
- [Testing guide](docs/testing.md)

## Data and security notes

- Market data is historical/delayed and subject to provider availability and redistribution terms.
- Local `.env` files, secrets, SQLite databases, trained model binaries, and generated datasets are ignored by Git. Do not commit credentials or personal financial data.
- Verify model performance on fresh, properly separated data before relying on any evaluation result.

The repository's distribution license has not yet been selected. Choose and document a license before public release or redistribution of data.
