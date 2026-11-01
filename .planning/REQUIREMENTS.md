# FinPilot Requirements

These requirements are derived from the canonical plan and the existing design
documents. They are intentionally scoped to the planned educational MVP and its
controlled advanced-learning extensions.

## Foundation

- Freeze the MVP scope, open technical decisions, interface contracts, data
  timing rules, model target, and test acceptance criteria before implementation.
- Keep market inputs limited to completed trading-session bars and preserve
  as-of/target timestamps.
- Record actual data-feasibility and provider observations; do not claim
  unsupported accuracy, live-news coverage, or profitability.

## Core MVP

- Provide an Expo/React Native TypeScript mobile application with the planned
  screens and explicit loading, empty, and error states.
- Provide a typed FastAPI backend with health checking and the frozen API
  contracts.
- Search stocks, show historical charts and technical indicators, and return a
  versioned UP/DOWN next-session probability with confidence information.
- Persist users, preferences, portfolios, holdings, predictions, and model
  metadata in SQLite.
- Analyze portfolio concentration, returns, covariance/correlation, and current
  risk; reject incomplete inputs rather than inventing values.
- Suggest long-only portfolio weights under explicit risk constraints.

## Advanced AI

- Add dated FinBERT sentiment only when source/timestamp availability is known
  and clearly labeled.
- Compare baseline and combined models using chronological, leakage-safe
  evaluation on the same samples.
- Provide SHAP explanations where model support is valid.
- Store predictions and evaluate outcomes only after the target session completes,
  idempotently.
- Treat FAISS as optional historical retrieval, not as a probability generator.

## Adaptive learning and delivery

- Retrain candidates only after configurable evidence thresholds.
- Validate candidates with walk-forward evaluation and champion/challenger
  comparison before promotion.
- Preserve model versions, promotion evidence, and rollback metadata.
- Expose model monitoring, run the complete test plan, and prepare a reproducible
  final demo and viva flow.
