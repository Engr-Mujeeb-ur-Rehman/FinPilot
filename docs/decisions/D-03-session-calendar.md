# D-03 — Trading Session Calendar

- **Decision:** Use the latest completed US trading day and target the next valid session, skipping weekends and holidays.
- **Owner/reviewers:** Both developers
- **Date:** 2026-11-01
- **Reason:** Predictions must not use unfinished bars or assign targets to non-trading days.
- **Consequence:** Session handling must use a US trading calendar and preserve as-of and target dates.
