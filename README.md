# FinPilot

FinPilot is an academic, Android-first financial decision-support project. It combines a React Native/Expo mobile app, a FastAPI backend, and a technical stock-direction model with portfolio risk analysis and optimization.

> **This is an educational tool, not investment advice, a brokerage, or an automated trading system. Predictions and optimization results do not guarantee returns.**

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

- Dated FinBERT sentiment supports a local headline import and classifies headlines from the preceding seven days through the official NYSE close.
- P2 is complete under the revised scope. Automatic news and the real technical versus sentiment-enhanced comparison are future advancements after the core project. [Project TODO](docs/TODO.md#future-advancements)
- The technical-only model remains active and unchanged. Its existing report records **49.45% test accuracy** and **0.5002 ROC-AUC**. Recent evaluation-code corrections have not been followed by a new training run, so those metrics have not been regenerated. The old backtest results are marked superseded in the report.
- The P1 physical-device check is still open: verify Expo Go can reach the backend over the same Wi-Fi network.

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

For web, run `npx expo start --web` from `mobile/`. The backend health endpoint is `http://127.0.0.1:8000/api/v1/health`. A physical Android device must use the computer's LAN IP, not `localhost`; the app has a server settings panel for configuring this address.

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
$env:FINPILOT_HEADLINES_CSV = (Resolve-Path 'ml/datasets/headlines.csv').Path
python -m uvicorn app.main:app --app-dir backend --port 8000
```

Supply a UTF-8 CSV you have permission to use with columns `ticker,title,source,published_at,url` and optional `provider_id`. Provide an explicit time zone in ISO 8601 timestamps. The service loads weights from disk and displays the import's original source and publication time. For historical evaluation, run `python ml/training/compare_sentiment_models.py --help` for the required headline and OHLCV inputs.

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

All 58 backend tests passed, including candidate rejection, promotion, and rollback. TypeScript and the Expo web build passed. The exported app connected to an isolated local API and displayed the active model, holdout results, and empty candidate and outcome states. Earlier checks also covered local FinBERT inference, FAISS retrieval, and the personal risk calculation.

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
