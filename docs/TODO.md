# FinPilot Project Todo

This is the actionable progress register for the project. The detailed implementation
sequence is tracked in [.planning/ROADMAP.md](../.planning/ROADMAP.md); this file records current status and the
work required to reach the final demo.

**Last updated:** 2026-11-01  
**Overall progress:** 30%  
**Current phase:** P1 — Project Setup  
**Current status:** P0 is approved for MVP implementation. The FastAPI and SQLite
foundations, polished Expo shell, shared UI components, market summary API, and
Markets-to-backend search slice, and stock detail/history view are implemented
and validated. Mobile-device verification and prediction/portfolio logic remain.
**Execution mode:** Solo developer. Complete both assigned workstreams and
self-review before advancing each phase.

## Status legend

- `[ ]` Pending
- `[~]` In progress
- `[x]` Complete
- `[!]` Blocked

## P0 — Foundation

- `[x]` Resolve the 10 open decisions in [P0_CHECKLIST.md](P0_CHECKLIST.md) and record accepted choices in `docs/decisions/`.
- `[~]` Run the data-feasibility probe and record actual provider, timing, invalid-ticker, offline, adjustment, news, and terms evidence. All safe checks are recorded; offline behavior and final calendar validation remain.
- `[x]` Complete the solo review and sign-off for requirements, workflow, architecture, API contracts, database schema, ML plan, testing plan, Git policy, and environment policy.

**P0 progress:** 67% (2 complete, 1 in progress; live offline-device and final calendar checks deferred)

## P1 — Core MVP

- `[x]` Create and install the Expo TypeScript mobile shell.
- `[x]` Create the FastAPI backend foundation and `/health` endpoint.
- `[~]` Connect mobile to backend over the local Wi-Fi network. The API client and
  LAN configuration are implemented; physical-device verification remains.
- `[x]` Build the eight mock-data screens with loading, empty, and error states.
- `[x]` Add shared frontend components, navigation, forms, and API-state handling.
- `[~]` Implement the frozen core API contracts. Health, preferences, portfolio,
  stock summary, and stock history contracts are implemented; prediction contracts remain.
- `[ ]` Implement SQLite schema, initialization, repositories, and persistence.
- `[ ]` Build completed-bar market data and feature-engineering pipeline.
- `[ ]` Train and evaluate the agreed baseline direction model.
- `[ ]` Integrate prediction serving, persistence, and mobile rendering.
- `[ ]` Implement portfolio risk analysis.
- `[ ]` Implement constrained portfolio optimization.

**P1 progress:** 42% (5/12 complete, 2 in progress)

## P2 — Advanced AI

- `[ ]` Add dated FinBERT sentiment with honest availability labeling.
- `[ ]` Compare technical-only and combined models on identical chronological samples.
- `[ ]` Add SHAP explanations and safe UI presentation.
- `[ ]` Add prediction history and completed-outcome evaluation.
- `[ ]` Add optional FAISS historical-experience retrieval.

**P2 progress:** 0% (0/5 complete)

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
