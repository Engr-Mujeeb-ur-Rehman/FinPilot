# FinPilot

**Academic project:** Adaptive AI-Based Financial Decision Support and Portfolio Risk Optimization System  
**Platform:** Android-first mobile application built with React Native, Expo and TypeScript  
**Backend:** Python / FastAPI, running on the same Wi-Fi network as the test phone  
**Budget:** No paid APIs or mandatory paid hosting.

> **Current status: P0 documentation and project folder skeleton only.** No app, API, training pipeline or database has been implemented or validated yet. The folders are placeholders for later phases.

## What FinPilot will do

FinPilot is an educational financial decision-support application. It will bring together historical/delayed stock prices, technical signals, available financial-news sentiment, stock-movement probability, portfolio risk analysis, risk-constrained allocation suggestions, prediction history and an adaptive model-evaluation workflow. **It is not a brokerage, an automatic trading system, or a guarantee of profitability.**

## Start here — in order

1. [PROJECT_PROPOSAL.md](docs/PROJECT_PROPOSAL.md) — source scope and objectives.
2. [WORKFLOW.md](WORKFLOW.md) — user, system, and model-feedback flows.
3. [ROADMAP.md](.planning/ROADMAP.md) — P0–P3 milestones and two-person phased assignments.
4. [SRS.md](docs/SRS.md) — system requirements and acceptance criteria.
5. [architecture.md](docs/architecture.md) — component architecture and data flow.
6. [frontend-spec.md](docs/frontend-spec.md) — mobile design, screens, states, and navigation.
7. [api-contracts.md](docs/api-contracts.md) — contract to freeze before frontend/backend integration.
8. [database-schema.md](docs/database-schema.md) — entities, relationships and data retention.
9. [data-and-ml.md](docs/data-and-ml.md) — data validation, ML baselines and evaluation.
10. [testing.md](docs/testing.md) and [P0_CHECKLIST.md](docs/P0_CHECKLIST.md).
11. [TODO.md](docs/TODO.md) — current progress and actionable work register.
12. [.planning/STATE.md](.planning/STATE.md) — tracked workflow state.

## Repo structure

```text
FinPilot/
├── README.md, WORKFLOW.md
├── docs/               # SRS, architecture, mobile UI, API, database, ML, tests
├── mobile/             # future Expo + React Native application
├── backend/            # future FastAPI + services + SQLite
├── ml/                 # future training notebooks, artifacts and evaluations
├── data/               # sample/raw/processed; real datasets must be license-checked
├── scripts/            # future data probes and outcome/retraining scripts
└── .github/            # collaboration and pull-request templates
```

## Team conventions

- **Both developers work in every phase.** In frontend, split screens; in backend, split endpoints/services; in database, split tables; in ML, split experiments. Swap reviews and integrate before advancing.
- Use `main` for approved stable work, `develop` for integration, `feature/...` for isolated tasks.
- Never commit `.env`, credentials, SQLite databases with user data, large model artifacts, or private investment information.
- Record actual test evidence. No predicted accuracy, sentiment availability, or retraining improvement is guaranteed.

## P0 stock-data feasibility command (run on your own laptop)

After installing Python and connecting to the internet:

```bash
python -m pip install -r scripts/requirements-data-probe.txt
python scripts/check_data_availability.py --ticker AAPL --period 1y
python scripts/check_data_availability.py --ticker 'INVALID$$' --period 1mo
```

Capture actual outputs in `docs/data-feasibility-results.md`. This check has **not** been executed against the provider in this starter bundle, and success depends on the network/provider.

## P0 boundary

Before real coding begins, both developers should approve the **open decisions** and checkboxes in [P0_CHECKLIST.md](docs/P0_CHECKLIST.md). The `mobile/`, `backend/` and `ml/` directories deliberately contain no runnable app yet.

## Local development (planned, not yet installed)

- VS Code, Python, Node.js, Git, Expo Go on Android.
- Mobile reaches FastAPI via `http://<laptop-LAN-IP>:8000` when both devices are on the same Wi-Fi. Do not use `localhost` as the phone's backend URL.
- Use available *historical/delayed* quotes from yfinance with caching and failure handling; data continuity and redistribution rights are not guaranteed by the library.
- Use public/offline news samples if timely free headlines are unavailable; never mislabel offline sentiment as live.

## Project license

Not yet selected. **Choose a license before publicly releasing the repository or redistributing training data.**
