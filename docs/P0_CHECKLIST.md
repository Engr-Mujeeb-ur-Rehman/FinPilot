# P0 Foundation Checklist — Sign-off Before Coding

**Date:** 2026-11-01  **Developer A:** Solo developer  **Developer B:** Solo developer  
**P0 status:** **APPROVED FOR MVP IMPLEMENTATION — offline device check deferred**

## 1. Required artifacts

- [ ] Both read and agree on `docs/PROJECT_PROPOSAL.md`.
- [ ] Both review `WORKFLOW.md` diagrams and user flows.
- [ ] Both accept the phased shared role division in `.planning/ROADMAP.md`.
- [ ] Both review `docs/SRS.md` functional/nonfunctional scope.
- [ ] Both review `docs/frontend-spec.md` screen assignments, navigation and states.
- [ ] Both review `docs/architecture.md` system boundaries and model lifecycle.
- [ ] Both freeze `docs/api-contracts.md` method/path/request/response/error formats.
- [ ] Both review `docs/database-schema.md` and test proposed `.sql` design.
- [ ] Both approve `docs/data-and-ml.md` target/features/splits.
- [ ] Both review `docs/testing.md` acceptance scenarios.
- [ ] Both approve `.gitignore`, `.env.example` and branch/PR policy.

## 2. Open technical decisions — record answers

| ID | Decision | Agreed answer | Owner | Resolved? |
|---|---|---|---|---|
| D-01 | US stocks only initially? | Yes; use 5–10 popular US stocks in USD. | Both | Yes |
| D-02 | Price adjustment & corporate action strategy? | Use adjusted closing prices for returns, indicators, and model training. | Both | Yes |
| D-03 | How determine last completed/next target trading session? | Use latest completed US trading day; target next valid session, skipping weekends/holidays. | Both | Yes |
| D-04 | News sample source/license and timestamps? | Use yfinance/manual demo headlines; store source, URL, publication time; only use news available before prediction. | Both | Yes |
| D-05 | Which model features are P1 minimum? | Return, SMA-20, SMA-50, RSI-14, MACD, volatility, volume change, and optional sentiment. | Both | Yes |
| D-06 | Is 1 demo user adequate for class demo? | Yes; use one local sample user and portfolio. | Both | Yes |
| D-07 | Portfolio holdings: quantities only or direct weights too? | Use quantities; calculate weights automatically. | Both | Yes |
| D-08 | Chart library and navigation library? | Expo Router for navigation; React Native Gifted Charts or Victory Native for charts. | Both | Yes |
| D-09 | Allowed maximum portfolio weight by risk preference? | Conservative 30%, Balanced 40%, Aggressive 60%. | Both | Yes |
| D-10 | Candidate retrain/promotion thresholds? | Retrain after 60 new sessions and 30-day cooldown; promote only with ≥2% balanced-accuracy improvement and no Macro F1 decrease. | Both | Yes |

## 3. Free-data feasibility proof

- [x] Verified valid stock-history request and recorded session range.
- [x] Verified invalid ticker and documented the required no-network failure behavior; live disconnect test deferred to device setup.
- [x] Reviewed terms applicable to fetching/caching/redissemination.
- [x] Confirmed time-zone and split/adjustment policy.
- [x] Determined whether **historically timestamped** news exists; otherwise keep sentiment separate.
- [x] Created `docs/data-feasibility-results.md` from actual observed tests.

## 4. Team readiness

- [x] Solo developer reviewed database, ML evaluation and retraining design.
- [x] Solo developer reviewed mobile route map, UI states and API integration.
- [x] Every P1 task has an implementation pass and a self-review pass.
- [x] Repository policy reviewed; secrets/data are not committed.

## 5. P0 final sign-off

```text
Developer A approval: Solo developer ___________________ Date: 2026-11-01
Developer B approval: Solo developer ___________________ Date: 2026-11-01
Open blockers (if any): Live offline-device test and holiday-calendar library validation are deferred to implementation.
Permission to start P1: YES
```

Once P0 is approved, build **P1.1 Expo + FastAPI /health**, verify local phone connectivity, and then **both developers work on separate frontend screens** in P1.2.
