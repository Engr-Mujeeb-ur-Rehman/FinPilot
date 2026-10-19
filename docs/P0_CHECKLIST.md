# P0 Foundation Checklist — Sign-off Before Coding

**Date:** __________  **Developer A:** __________  **Developer B:** __________  
**P0 status:** **DRAFT — NOT SIGNED OFF**

## 1. Required artifacts

- [ ] Both read and agree on `docs/PROJECT_PROPOSAL.md`.
- [ ] Both review `WORKFLOW.md` diagrams and user flows.
- [ ] Both accept `PLAN.md` **phase-based shared role division**.
- [ ] Both review `docs/SRS.md` functional/nonfunctional scope.
- [ ] Both review `docs/frontend-spec.md` screen assignments, navigation and states.
- [ ] Both review `docs/architecture.md` system boundaries and model lifecycle.
- [ ] Both freeze `docs/api-contracts.md` method/path/request/response/error formats.
- [ ] Both review `docs/database-schema.md` and test proposed `.sql` design.
- [ ] Both approve `docs/data-and-ml-plan.md` target/features/splits.
- [ ] Both review `docs/testing-plan.md` acceptance scenarios.
- [ ] Both approve `.gitignore`, `.env.example` and branch/PR policy.

## 2. Open technical decisions — record answers

| ID | Decision | Agreed answer | Owner | Resolved? |
|---|---|---|---|---|
| D-01 | US stocks only initially? | TBD | Both | No |
| D-02 | Price adjustment & corporate action strategy? | TBD | Both | No |
| D-03 | How determine last completed/next target trading session? | TBD | Both | No |
| D-04 | News sample source/license and timestamps? | TBD | Both | No |
| D-05 | Which model features are P1 minimum? | TBD | Both | No |
| D-06 | Is 1 demo user adequate for class demo? | TBD | Both | No |
| D-07 | Portfolio holdings: quantities only or direct weights too? | TBD | Both | No |
| D-08 | Chart library and navigation library? | TBD | Both | No |
| D-09 | Allowed maximum portfolio weight by risk preference? | TBD | Both | No |
| D-10 | Candidate retrain/promotion thresholds? | TBD; define before P3 | Both | No |

## 3. Free-data feasibility proof

- [ ] Verified valid stock-history request and recorded session range.
- [ ] Verified invalid ticker and no-internet behavior.
- [ ] Reviewed terms applicable to fetching/caching/redissemination.
- [ ] Confirmed time-zone and split/adjustment policy.
- [ ] Determined whether **historically timestamped** news exists; otherwise keep sentiment separate.
- [ ] Created `docs/data-feasibility-results.md` from *actual observed* tests.

## 4. Team readiness

- [ ] Developer A can explain database, ML evaluation and retraining design.
- [ ] Developer B can explain mobile route map, UI states and API integration.
- [ ] Every P1 task has one implementer and the other reviewer.
- [ ] GitHub repository private/public choice agreed; secrets/data not committed.

## 5. P0 final sign-off

```text
Developer A approval: ___________________ Date: _______
Developer B approval: ___________________ Date: _______
Open blockers (if any): _______________________________
Permission to start P1: YES / NO
```

Once P0 is approved, build **P1.1 Expo + FastAPI /health**, verify local phone connectivity, and then **both developers work on separate frontend screens** in P1.2.
