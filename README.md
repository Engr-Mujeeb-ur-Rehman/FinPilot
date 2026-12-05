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
- API/UI contract for sentiment availability. The app can report that sentiment is unavailable instead of presenting fabricated headlines or scores.

### In progress: Phase 12, sentiment

- The sentiment endpoint currently reports data as unavailable. **No live news provider or FinBERT classifier is enabled.**
- Provider approval, data rights, model licensing, and final cutoff policies remain decision gates before live sentiment work.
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

The latest recorded verification passed **46 backend tests** and the mobile type-check. No model retraining was performed as part of the latest technical evaluation corrections.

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
