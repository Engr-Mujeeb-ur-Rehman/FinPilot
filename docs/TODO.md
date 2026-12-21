# FinPilot Project Todo

This is the actionable progress register for the project. The detailed implementation
sequence is tracked in [.planning/ROADMAP.md](../.planning/ROADMAP.md); this file records current status and the
work required to reach the final demo.

**Last updated:** 2026-12-11
**Current phase:** Core implementation complete through P3

**Current status:** P3 software, release checks, web acceptance, and demo preparation are complete. The P1 physical Android Wi-Fi check remains open. A real candidate release awaits a fresh holdout with enough completed sessions.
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

- `[x]` Research Phase 12 implementation and repository integration ([research notes](../.planning/phases/12-finbert-sentiment/12-RESEARCH.md)).
- `[x]` Create and verify Phase 12 execution plans with explicit provider, data-rights, cutoff, dependency, and model-license approval gates ([plans](../.planning/phases/12-finbert-sentiment/)).
- `[x]` Dated FinBERT sentiment via local CSV import with an NYSE close cutoff and provenance. The approved local model passed a real CPU inference check for all three labels.
- `[x]` Train an offline Financial PhraseBank sentiment baseline on the upstream archive (Kaggle download was unavailable); test macro F1 0.739 on 726 held-out sentences. It is separate from the stock-direction model. See [training notes](kaggle-sentiment-training.md).
- `[x]` Add native Tree SHAP explanations for active XGBoost predictions with log-odds labeling in the stock-detail UI; leave explanations unavailable for unsupported models.
- `[x]` Add prediction history and completed-outcome evaluation (implemented early in `repositories.py` & `/predictions/history`).
- `[x]` Historical retrieval uses prior resolved predictions within the same account. Verified with NumPy and optional FAISS.
- `[x]` Stock Details → Your Risk combines historical loss, recent sentiment when available, and the user's buy size, existing exposure, available cash, and affordable loss. Backend, TypeScript, and calculation checks passed. Physical device verification remains open under P1.

**P2 progress:** Complete (8/8 under the revised scope).

## P3 — Adaptive Learning and Final Polish

- `[x]` Implement candidate retraining, shared chronological evaluation, promotion thresholds, versioned artifacts, maintainer review, and rollback metadata. Verified with isolated fixtures. A real release awaits an untouched holdout after December 3, 2026.
- `[x]` Show active and previous models, candidate status, release dates, accuracy, F1, and resolved outcomes in Insights.
- `[x]` Verify release and API contracts, holdout boundary checks, failed and stale candidate rejection, rollback, TypeScript, Expo web export, and the web demo connection and monitoring views. The separate physical Android check remains under P1.
- `[x]` Document reproducible setup, release operations, demo flow, and viva topics in [RUN.md](../RUN.md#p3-model-operations).

**P3 progress:** Complete (4/4). Verification: 58 backend tests, TypeScript, web export, and local browser monitoring checks.

## Future Advancements

Revisit after the core project is finished.

- `[ ]` Enable automatic live news after selecting a provider with permission for retrieval and display.
- `[ ]` Run the technical-only versus sentiment-enhanced comparison once verified ticker-linked news covers the training, validation, and test periods. The comparison command and fixture tests are ready. [FNSPID sample audit](../ml/evaluation/p2_fnspid_audit.json)

## Progress rule

Do not mark a task complete because code exists. Mark it complete only after the
phase's implementation, review, integration test, and documentation evidence have
passed. Keep the current percentage synchronized with the tracked session todo
records when work advances.
