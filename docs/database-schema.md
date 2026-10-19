# Database Design — SQLite (P0 Proposal)

## 1. Principles

- Start with **one local demo user**, no passwords or brokerage credentials.
- Prices/features can live in cache/Parquet in P1; SQLite holds user preferences, holdings, saved predictions, outcomes, and model versions.
- Enable `PRAGMA foreign_keys = ON` for each SQLite connection.
- Store dates consistently as exchange-session `YYYY-MM-DD`; timestamp as UTC ISO 8601.
- Use transactions to update multi-record state; do not store a prediction outcome until the target bar is final.
- Use integer IDs, explicit foreign keys, unique constraints and nullable optional fields.

## 2. Entity relationship diagram

```mermaid
erDiagram
  USERS ||--|| USER_PREFERENCES : has
  USERS ||--o{ PORTFOLIOS : owns
  PORTFOLIOS ||--o{ PORTFOLIO_HOLDINGS : contains
  USERS ||--o{ PREDICTIONS : records
  MODEL_VERSIONS ||--o{ PREDICTIONS : produced
  PREDICTIONS ||--o| PREDICTION_OUTCOMES : evaluated_by
  MODEL_VERSIONS ||--o{ MODEL_METRICS : evaluated_with
  PREDICTIONS ||--o| EXPERIENCES : indexed_as
  USERS { integer id PK string display_name }
  USER_PREFERENCES { integer user_id PK string risk_level string investment_horizon }
  PORTFOLIOS { integer id PK integer user_id FK string name }
  PORTFOLIO_HOLDINGS { integer id PK integer portfolio_id FK string ticker real quantity real average_cost }
  MODEL_VERSIONS { integer id PK string name string version string status }
  PREDICTIONS { integer id PK integer user_id FK integer model_version_id FK string ticker string as_of_session string target_session }
  PREDICTION_OUTCOMES { integer prediction_id PK integer actual_direction real actual_return }
  MODEL_METRICS { integer id PK integer model_version_id FK string split_name real f1 }
  EXPERIENCES { integer id PK integer prediction_id FK integer vector_id }
```

## 3. Table design

| Table | Purpose | Who implements first |
|---|---|---|
| `users` | local demo profile | A |
| `user_preferences` | risk level and horizon | A |
| `portfolios` | portfolio metadata | A |
| `portfolio_holdings` | ticker quantity and average cost | A |
| `model_versions` | active/candidate/rejected artifact registry | B |
| `predictions` | immutable signal, completed as-of bar, next target session, feature snapshot | B |
| `prediction_outcomes` | actual target direction and return | B |
| `model_metrics` | version/time-window evaluation results | B |
| `experiences` | mapping between prediction rows and optional FAISS vector IDs | B/P2 |

## 4. SQL design artifact

See **[`database-schema.sql`](database-schema.sql)**. It is schema-design SQL, not an already initialized application database. P1 will add migration/initialization scripts and repository tests.

## 5. Important data rules

- `portfolio_holdings` is unique on `(portfolio_id, ticker)`; update row instead of duplicating the holding.
- Predictions are unique on `(user_id, ticker, as_of_session, model_version_id)` for the demo; repeated saves return the existing record.
- Prediction outcomes have a unique FK to prediction (one outcome per prediction).
- A prediction is never edited after saving; a later evaluation adds the outcome separately.
- Features are stored as serialized JSON from the inference time, with schema version recorded so later retraining does not retroactively change them.
- If market data has gaps or pending target bar, keep `prediction_outcomes` empty and report status pending.
- FAISS vectors should only index **resolved past cases**, with metadata linking back to the SQLite rows. In P0/P1, its table may remain unused.
- Do not embed or upload real account identifiers, investor identities, personal holdings or brokerage secrets to a public repository.

## 6. SQLite limits and production caveat

Suitable for one-laptop demo. SQLite is not a drop-in shared multi-user cloud database. Public release requires app authentication, per-user authorization, HTTPS, privacy controls, data migration and data-source licensing review.
