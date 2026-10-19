# Offline Sample Data Rules

Put a small **synthetic** OHLCV fixture here when implementing P1 UI or unit tests.

- Label it `sample` / `synthetic` at API and UI layers.
- Avoid real financial news reused without a clear license.
- Synthetic data is only for connectivity, screen layouts, and unit tests, **not** for claims about model accuracy or trading performance.
- Keep provider-fetched data in `data/raw/` and out of Git.
