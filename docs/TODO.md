# FinPilot Project Todo

This is the actionable progress register for the project. The detailed implementation
sequence is tracked in [.planning/ROADMAP.md](../.planning/ROADMAP.md); this file records current status and the
work required to reach the final demo.

**Last updated:** 2026-12-21
**Current phase:** P4 — Standalone Android release

**Current status:** P3 software, release checks, web acceptance, and demo preparation are complete. The physical Android check passed over wireless ADB. A real candidate release awaits a fresh holdout with enough completed sessions.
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
- `[x]` Connect Expo Go to the local backend over Wi-Fi. Verified on a Pixel 8 Pro with wireless ADB port forwarding and a fresh account with no holdings.
- `[x]` Build all core screens plus `SignIn`, `SignUp`, and `Admin` screens with loading, empty, offline, and error states.
- `[x]` Add shared frontend components, navigation, forms, and API-state handling.
- `[x]` Implement the core P1 API contracts (`/health`, `/stocks/{ticker}`, `/stocks/{ticker}/history`, `/stocks/{ticker}/analysis`, `/predictions`, `/predictions/history`, `/models/status`, `/preferences`, `/portfolios` CRUD, `/analyze`, `/optimize`).
- `[x]` Implement SQLite schema, startup migrations, repositories, per-user isolation, idempotent prediction saving, and outcome maturation (`backend/app/db/repositories.py`).
- `[x]` Build completed-bar market data, NYSE holiday calendar, and leak-free feature-engineering pipeline (`backend/app/services/feature_engineering.py`).
- `[x]` Train and evaluate baseline direction models (`E0` Naive, `E1` Logistic Regression, `E2` Random Forest, `E3` XGBoost) on chronological splits (`ml/training/train_baselines.py` & `ml/evaluation/p1_baseline_report.md`).
- `[x]` Integrate prediction serving, SQLite persistence, model status, and mobile rendering (`StockDetailScreen` & `InsightsScreen`).
- `[x]` Implement backend portfolio risk analysis (returns, covariance, correlation matrix, diversification score) and connect `PortfolioScreen`.
- `[x]` Implement constrained SciPy SLSQP portfolio optimization (`POST /portfolios/{id}/optimize`) with infeasibility checks and mobile comparison UI.

**P1 progress:** 100% (12/12 complete)

## P2 — Advanced AI

- `[x]` Research Phase 12 implementation and repository integration ([research notes](../.planning/phases/12-finbert-sentiment/12-RESEARCH.md)).
- `[x]` Create and verify Phase 12 execution plans with explicit provider, data-rights, cutoff, dependency, and model-license approval gates ([plans](../.planning/phases/12-finbert-sentiment/)).
- `[x]` Dated FinBERT sentiment via local CSV import with an NYSE close cutoff and provenance. The approved local model passed a real CPU inference check for all three labels.
- `[x]` Train an offline Financial PhraseBank sentiment baseline on the upstream archive (Kaggle download was unavailable); test macro F1 0.739 on 726 held-out sentences. It is separate from the stock-direction model. See [training notes](kaggle-sentiment-training.md).
- `[x]` Add native Tree SHAP explanations for active XGBoost predictions with log-odds labeling in the stock-detail UI; leave explanations unavailable for unsupported models.
- `[x]` Add prediction history and completed-outcome evaluation (implemented early in `repositories.py` & `/predictions/history`).
- `[x]` Historical retrieval uses prior resolved predictions within the same account. Verified with NumPy and optional FAISS.
- `[x]` Stock Details → Your Risk combines historical loss, recent sentiment when available, and the user's buy size, existing exposure, available cash, and affordable loss. Backend, TypeScript, and calculation checks passed. Verified on Android with automatically fetched AAPL and F news.

**P2 progress:** Complete (8/8 under the revised scope).

## P3 — Adaptive Learning and Final Polish

- `[x]` Implement candidate retraining, shared chronological evaluation, promotion thresholds, versioned artifacts, maintainer review, and rollback metadata. Verified with isolated fixtures. A real release awaits an untouched holdout after December 3, 2026.
- `[x]` Show active and previous models, candidate status, release dates, accuracy, F1, and resolved outcomes in Insights.
- `[x]` Verify release and API contracts, holdout boundary checks, failed and stale candidate rejection, rollback, TypeScript, Expo web export, and the web demo connection and monitoring views.
- `[x]` Document reproducible setup, release operations, demo flow, and viva topics in [RUN.md](../RUN.md#p3-model-operations).

**P3 progress:** Complete (4/4). Verification: 58 backend tests, TypeScript, web export, and local browser monitoring checks.

## P4 — Standalone Android release on free services

Target a signed APK with a Cloudflare Worker, persistent D1 storage and local Android model inference. Use free plans only. Keep the local FastAPI project available for development. Never upload the developer database, session tokens or signing keys.

1. `[x]` Production security and configuration. Protect native sessions, remove demo access in releases, enforce HTTPS and test authorization.
2. `[x]` Deploy the D1 database and verify versioned schema migrations and account isolation.
3. `[x]` Deploy the Cloudflare API and validate the on-device FinBERT and direction models against reference outputs.
4. `[x]` Connect the mobile application to the deployed HTTPS API and verify account, news, risk and portfolio flows.
5. `[x]` Create the application icon and splash screen.
6. `[x]` Build a signed standalone release APK and verify its signature.
7. `[x]` Install on the Pixel 8 Pro and test from a fresh account with zero holdings.
8. `[ ]` Confirm sign-in, live prices, news, risk and persistence over mobile data with the laptop switched off.

**P4 progress:** 7/8 verified. D1 migrations and Worker deployed. Live and local two-account isolation, desktop ONNX and XGBoost parity checks and a live AAPL smoke test passed. ARM64 APK signed and verified with APK Signature Schemes v2 and v3. Version 0.1.1 installed over 0.1.0 on Pixel 8 Pro. Verified zero-holdings AAPL risk with 16 headlines, TSLA search and refresh, unavailable-symbol retry, MSFT recovery and logout. Cellular verification with the laptop off remains open. See the [release guide](ANDROID_RELEASE.md).

## Future Advancements

Revisit after the core project is finished.

- `[x]` Fetch ticker-tagged Yahoo Finance headlines on demand for personal use and score them with local FinBERT.
- `[ ]` Run the technical-only versus sentiment-enhanced comparison once verified ticker-linked news covers the training, validation, and test periods. The comparison command and fixture tests are ready. [FNSPID sample audit](../ml/evaluation/p2_fnspid_audit.json)

## Progress rule

Do not mark a task complete because code exists. Mark it complete only after the
phase's implementation, review, integration test, and documentation evidence have
passed. Keep the current percentage synchronized with the tracked session todo
records when work advances.
