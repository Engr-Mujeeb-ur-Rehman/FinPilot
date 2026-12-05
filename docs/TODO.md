# FinPilot Project Todo

This is the actionable progress register for the project. The detailed implementation
sequence is tracked in [.planning/ROADMAP.md](../.planning/ROADMAP.md); this file records current status and the
work required to reach the final demo.

**Last updated:** 2026-12-04  
**Overall progress:** 65%  
**Current phase:** P1 Complete (Code & Automated Tests) → P2 Phase 12 (FinBERT Sentiment) planned; implementation not started
**Current status:** All P1 Core MVP software slices (Phases 1–11) plus multi-user Authentication & Admin RBAC (`D-11`) are implemented, integrated end-to-end, and verified (`32` backend pytest tests, TypeScript check, and Metro web bundle passing). Only manual physical Android Wi-Fi handset verification remains open from P1.  
**Execution mode:** Solo developer. Complete both assigned workstreams and self-review before advancing each phase.

## Status legend

- `[ ]` Pending
- `[~]` In progress
- `[x]` Complete
- `[!]` Blocked

## P0 — Foundation

- `[x]` Resolve the 10 open decisions in [P0_CHECKLIST.md](P0_CHECKLIST.md) and record accepted choices in `docs/decisions/` (plus `D-11` for Auth & Admin RBAC).
- `[x]` Run the data-feasibility probe and implement NYSE holiday/completed-bar calendar handling (`backend/app/services/calendar.py`).
- `[x]` Complete the solo review and sign-off for requirements, workflow, architecture, API contracts, database schema, ML plan, testing plan, Git policy, and environment policy.

**P0 progress:** 100% (3/3 complete)

## P1 — Core MVP

- `[x]` Create and install the Expo TypeScript mobile shell (React Navigation bottom tabs, stacks, Warm Editorial & Graphite/Sage themes).
- `[x]` Create the FastAPI backend foundation, `/health` endpoint, authentication (`/auth/*`), and administrator panel (`/admin/*`).
- `[~]` Connect mobile to backend over the local Wi-Fi network. Web/localhost integration and configurable LAN URL (`ServerSettingsPanel` & `ProfileScreen`) are verified; manual physical Android handset check remains.
- `[x]` Build all core screens plus `SignIn`, `SignUp`, and `Admin` screens with loading, empty, offline, and error states.
- `[x]` Add shared frontend components, navigation, forms, and API-state handling.
- `[x]` Implement the core P1 API contracts (`/health`, `/stocks/{ticker}`, `/stocks/{ticker}/history`, `/stocks/{ticker}/analysis`, `/predictions`, `/predictions/history`, `/models/status`, `/preferences`, `/portfolios` CRUD, `/analyze`, `/optimize`).
- `[x]` Implement SQLite schema, startup migrations, repositories, per-user isolation, idempotent prediction saving, and outcome maturation (`backend/app/db/repositories.py`).
- `[x]` Build completed-bar market data, NYSE holiday calendar, and leak-free feature-engineering pipeline (`backend/app/services/feature_engineering.py`).
- `[x]` Train and evaluate baseline direction models (`E0` Naive, `E1` Logistic Regression, `E2` Random Forest, `E3` XGBoost) on chronological splits (`ml/training/train_baselines.py` & `ml/evaluation/p1_baseline_report.md`).
- `[x]` Integrate prediction serving, SQLite persistence, model status, and mobile rendering (`StockDetailScreen` & `InsightsScreen`).
- `[x]` Implement backend portfolio risk analysis (returns, covariance, correlation matrix, diversification score) and connect `PortfolioScreen`.
- `[x]` Implement constrained SciPy SLSQP portfolio optimization (`POST /portfolios/{id}/optimize`) with infeasibility checks and mobile comparison UI.

**P1 progress:** 96% (11/12 complete, 1 awaiting physical Android phone check)

## P2 — Advanced AI

- `[x]` Research Phase 12 implementation and repository integration; no sentiment code has been implemented yet ([research notes](../.planning/phases/12-finbert-sentiment/12-RESEARCH.md)).
- `[x]` Create and verify Phase 12 execution plans with explicit provider, data-rights, cutoff, dependency, and model-license approval gates ([plans](../.planning/phases/12-finbert-sentiment/)).
- `[ ]` Implement Phase 12 sentiment after the plan's decision checkpoint; live-news retrieval, FinBERT dependency/model use, and final cutoff/API policies are not yet approved.
- `[ ]` Add dated FinBERT sentiment with honest availability labeling.
- `[ ]` Compare technical-only and combined models on identical chronological samples.
- `[ ]` Add SHAP explanations and safe UI presentation.
- `[x]` Add prediction history and completed-outcome evaluation (implemented early in `repositories.py` & `/predictions/history`).
- `[ ]` Add optional FAISS historical-experience retrieval.

**P2 progress:** 20% (1/5 complete)

## P3 — Adaptive Learning and Final Polish

- `[ ]` Implement candidate retraining, champion/challenger validation, promotion thresholds, and rollback metadata.
- `[ ]` Add model monitoring UI.
- `[ ]` Complete unit, integration, mobile/backend, data-leakage, contract, failure-mode, and acceptance testing.
- `[ ]` Complete documentation, demo preparation, reproducible setup, and viva preparation.

**P3 progress:** 0% (0/4 complete)

## Progress rule

Do not mark a task complete because code exists. Mark it complete only after the
phase's implementation, review, integration test, and documentation evidence have
passed. Keep the current percentage synchronized with the tracked session todo
records when work advances.
