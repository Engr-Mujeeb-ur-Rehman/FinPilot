# Data Feasibility Results — Evidence Log

**Status:** MOSTLY TESTED. Core OHLCV, invalid-ticker, repeat-response, news,
and basic session-index checks were run on 2026-11-01. Offline behavior still
requires a deliberate disconnected-network run, and the final provider policy
decision requires project-owner review.  
**Planned provider:** yfinance for daily US stock history (subject to availability and terms).

| Check | Ticker / conditions | Result | Evidence file | Developer | Date |
|---|---|---|---|---|---|
| DF-01 OHLCV download | AAPL, 1y daily | PASS — 251 rows; 2025-10-31 through 2026-10-30; Open/High/Low/Close/Volume | `data/sample/aapl-feasibility.json` | Copilot | 2026-11-01 |
| DF-02 Invalid ticker | `INVALID$$` | PASS — provider returned no rows and the probe exited with failure status as expected | `data/sample/invalid-feasibility.json` | Copilot | 2026-11-01 |
| DF-03 Adjustment policy | AAPL, `auto_adjust=true` | PASS — probe requested adjusted daily prices | `data/sample/aapl-feasibility.json` | Copilot | 2026-11-01 |
| DF-04 Repeat/caching | AAPL, two identical 1mo requests | PASS for repeat consistency — both returned 23 rows with identical SHA-256; application cache is not implemented yet | terminal run | Copilot | 2026-11-01 |
| DF-05 Offline behavior | Network disconnected | NOT RUN — do not simulate by disrupting the active environment | — | — | — |
| DF-06 Historical news feasibility | AAPL, yfinance `get_news(count=10)` | INCONCLUSIVE/EMPTY — returned `[]`; use timestamped permitted/manual demo headlines and label availability | terminal run | Copilot | 2026-11-01 |
| DF-07 Session/time zone | AAPL, 1y daily | PASS for basic index checks — `America/New_York`, 0 weekend rows, 0 duplicates, ordered index; holiday-calendar library validation remains pending | terminal run | Copilot | 2026-11-01 |
| DF-08 Provider terms | Official Yahoo Terms of Service review | REVIEWED — treat yfinance/Yahoo data as subject to current terms; do not redistribute raw data or present the source as an exchange-grade/public data service without permission | [Yahoo Terms](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html) | Copilot | 2026-11-01 |

Record observed columns, row count, first/last session, modified close policy, errors, and anything that prevents reliable model training. The experiment is a feasibility check, **not** evidence of prediction accuracy.

## Observed evidence

- Provider: yfinance.
- AAPL returned adjusted daily OHLCV with `auto_adjust=true`; no missing
  required fields, duplicate sessions, or out-of-order sessions were reported.
- The observed session index included `-04:00`, consistent with the US market
  timezone during the tested period. A full holiday/session-calendar check is
  still pending.
- The provider returned an HTTP 404/no-data response for `INVALID$$`; the
  application must expose this as a clear invalid/unavailable-symbol error.
- Two identical AAPL requests returned the same 23 rows and SHA-256 hash,
  demonstrating repeat consistency but not an application cache.
- `get_news(count=10)` returned an empty list for AAPL during the test; current
  news availability cannot be assumed.
- Yahoo's official terms were reviewed. Keep raw source data private, avoid
  redistribution/repackaging, and re-check the terms before public release.
- This result does not establish real-time availability, exchange-grade
  reliability, news licensing, caching behavior, or model quality.
