# D-04 — News Source and Timestamps

- **Decision:** Use yfinance or manually prepared demo headlines; store source, URL, and publication time; use only news available before prediction.
- **Owner/reviewers:** Both developers
- **Date:** 2026-11-01
- **Reason:** Timestamped inputs are required to prevent future-information leakage.
- **Consequence:** News availability and demo/manual data must be labeled clearly, with licensing and source limitations documented.
