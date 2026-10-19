# Test Strategy and Acceptance — P0

Tests are planned requirements, not executed results.

## 1. Test levels

| Layer | Test types | Initial owner |
|---|---|---|
| Mobile | navigation, forms, accessibility, async states | A and B split screens |
| API | request contracts, validation, status codes, no side effects on GET | A/B split endpoints |
| Database | CRUD, foreign keys, uniqueness, repeat/idempotent save | A/B split tables |
| Features | known sample indicator calculations, incomplete windows | A/B split functions |
| ML | chronological split, no leakage, consistent artifact schema, baseline comparison | A/B split models |
| Portfolio | weights sum to 1; impossible constraints; correct covariance shape | A/B split math |
| Adaptive | only mature outcomes; candidate rejected/accepted; rollback | A/B split pipeline |

## 2. Required scenario IDs

| ID | Test scenario | Expected outcome |
|---|---|---|
| T-01 | Android phone and laptop share Wi-Fi and app calls `/health` | status `ok` |
| T-02 | Android uses `localhost` as API host | documented failure; corrected to laptop LAN IP |
| T-03 | Invalid ticker entered | readable validation error; no crash |
| T-04 | Valid historical stock query | chronological bars with source/date; or explicit unavailable |
| T-05 | Download unavailable | stale/sample/offline label, never fake 'live' data |
| T-06 | Model predicts with incomplete feature history | reject with reason rather than silently fill future data |
| T-07 | Analyze stock twice without `POST /predictions` | no duplicate saved prediction |
| T-08 | Save same prediction twice | same stored ID; uniqueness preserved |
| T-09 | Empty portfolio analysis | useful validation error |
| T-10 | Allocation constraint `2 assets × max 0.4` | infeasible; no suggested allocation |
| T-11 | Valid 2+ asset portfolio | correlation/covariance and current risk shown |
| T-12 | Next-session result not completed | prediction remains pending |
| T-13 | Completed target close available | exactly one outcome record added |
| T-14 | Retraining candidate performs worse | active version unchanged |
| T-15 | Candidate passes pre-agreed criteria | version promoted; previous retained for rollback |
| T-16 | FinBERT/news data missing | optional feature shows unavailable, core stock analysis works |
| T-17 | Test screen with high font scaling | text remains readable and tappable |
| T-18 | Change risk preference and relaunch | preference persists |
| T-19 | Portfolio optimization result | weights within bounds and sum to 1 |
| T-20 | AI model metrics dashboard without matured predictions | displays 'insufficient results', not fabricated percent |

## 3. ML evaluation review

Check: completed-bar inputs only; labels target the next trading session; no scaler fitted on test; fold boundaries by date; sentiment timestamps precede prediction; baseline comparison with confidence intervals where possible. Keep training logs and report **actual** metrics, whether good or poor.

## 4. Entry/exit rules

- A phase starts only after both developers accept its APIs/interfaces and split work.
- A phase exits only after both branches merged, tests passed and either developer can explain the other person's changes.
- P0 exit requires documented approval, not a runnable model.
- Final end-to-end demo: mobile → API → stock data → model → save → DB → portfolio risk/optimizer → previous prediction evaluation (if matured) → UI.

## 5. Evidence record template

```text
Test ID:
Commit / branch:
Developer:
Environment (OS, phone, Python/Node versions):
Input:
Expected:
Actual:
Pass / Fail / Blocked:
Evidence (log/screenshot):
Follow-up issue:
```
