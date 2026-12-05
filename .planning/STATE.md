---
gsd_state_version: "1.0"
current_phase: 12
status: unknown
last_updated: "2026-12-05T02:51:36.460Z"
state_head: c6ed5657e2f1c57a788f2f580e579cfc9b9900fb
progress:
  total_phases: 1
  completed_phases: 0
  total_plans: 2
  completed_plans: 0
  percent: 0
current_phase_name: FinBERT-Sentiment
---

# FinPilot State

**Current phase:** 12
**Overall progress:** 65%  
**Last updated:** 2026-12-04  
**Execution mode:** Solo developer; execute both Developer A and Developer B assignments sequentially.

## Completed

- **P0 Foundation (100%):** Repository structure, requirements, workflow, architecture, API contracts, database schema, ML plan, testing plan, NYSE holiday-aware trading session calendar, and technical decisions `D-01`..`D-11`.
- **Frontend & Auth/Admin (`P1` Phases 1–3 + `D-11`):**
  - Complete React Navigation Expo app (`Home`, `Markets`, `StockDetail`, `Portfolio`, `AddHolding`, `Insights`, `Profile`, plus `SignIn`, `SignUp`, and role-gated `Admin` panel).
  - Salted PBKDF2-HMAC-SHA256 + revocable HS256 JWT sessions (`auth_sessions`), brute-force throttling, per-user workspace isolation, and admin user governance (`GET /admin/stats`, `GET/PATCH/DELETE /admin/users`).
- **Backend Data, ML & Prediction Serving (`P1` Phases 4–9):**
  - Completed-bar market data normalization & TTL cache (`backend/app/services/market_data.py`), NYSE holiday calendar (`calendar.py`), and leak-free 15-feature technical pipeline (`feature_engineering.py`, `p1-tech-v1`).
  - Chronological baseline experiments trained & evaluated across 8 US stocks (`3,608` rows: `E0` Naive, `E1` Logistic Regression, `E2` Random Forest, `E3` XGBoost); `xgb-p1-v1` promoted via validation score and documented in `ml/evaluation/p1_baseline_report.md` and `docs/model-card.md`.
  - Read-only `GET /stocks/{ticker}/analysis`, idempotent `POST /predictions`, outcome-maturing `GET /predictions/history`, and `GET /models/status` integrated with `StockDetailScreen` and `InsightsScreen`.
- **Portfolio Risk & SciPy Optimization (`P1` Phases 10–11):**
  - Full portfolio & holdings SQLite CRUD (`/portfolios`, `/holdings`, `/reset-demo`), historical covariance/correlation & diversification diagnostics (`POST /portfolios/{id}/analyze`), and constrained long-only **SciPy SLSQP** minimum-variance optimization (`POST /portfolios/{id}/optimize`) integrated with `PortfolioScreen`.
- **Verification:** `32` backend `pytest` tests, TypeScript `tsc --noEmit`, and Metro web export passing.

## Remaining / Deferred

- **Physical Android handset check (`T-01`):** Test Expo Go on an Android phone against `http://<LAPTOP_LAN_IP>:8000/api/v1` over shared Wi-Fi.
- **P2 Advanced AI:** Dated FinBERT sentiment (`Phase 12`), technical vs. combined model comparison (`Phase 13`), real per-prediction SHAP explanations (`Phase 14`), and optional FAISS historical analog retrieval (`Phase 17`).
- **P3 Adaptive Learning:** Candidate retraining, champion/challenger promotion & rollback (`Phase 18–19`), final E2E acceptance evidence, and viva demo prep.

## Next actions

1. Run physical Android Expo Go connectivity check over Wi-Fi (`T-01`).
2. Begin **P2 Phase 12–14**: dated FinBERT sentiment pipeline and real `TreeExplainer` SHAP attributions for `xgb-p1-v1`.
