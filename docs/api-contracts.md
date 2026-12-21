# API Contracts — Draft v1

**Prefix:** `/api/v1`  
**Transport:** HTTP JSON on local Wi-Fi for P1 demo; HTTPS and authentication **required** before public access.  
**All timestamps:** ISO 8601 with timezone for instants, `YYYY-MM-DD` for exchange-local trading sessions.  
**API base URL on Android phone:** `http://<LAPTOP_LAN_IP>:8000/api/v1` (never `localhost`).

## 1. Shared response rules

- Prices include `currency`, `source`, `as_of_session` and `retrieved_at`; do **not** claim live quote.
- `probability_up` (0..1) is a model probability **estimate**; if not calibrated, set `calibrated: false` and label it honestly.
- Sentiment must be an explicit typed available/unavailable result; SHAP may be `null` or unavailable instead of made-up values.
- `GET` endpoints must not create persisted prediction records. `POST /predictions` saves a prediction.
- API changes require updating this document, TypeScript interfaces and both reviewers' approval.

### Standard error shape

```json
{
  "error": {
    "code": "INVALID_TICKER",
    "message": "Enter a valid supported stock symbol.",
    "details": {"ticker": "!!!"}
  }
}
```

Use: `400` invalid request, `404` absent resource/ticker, `409` conflicting write, `422` schema invalid, `503` upstream price data unavailable, `500` unexpected server error. Unexpected failures must not return raw stack traces to phone.

## 2. Planned MVP routes

| Method | Endpoint | Description | P |
|---|---|---|---|
| GET | `/health` | API connectivity check | P1 |
| GET | `/stocks/{ticker}` | stock summary from last available completed bar | P1 |
| GET | `/stocks/{ticker}/history?period=1y` | OHLCV series with timestamps | P1 |
| GET | `/stocks/{ticker}/analysis` | compute read-only analysis preview | P1 |
| POST | `/predictions` | persist model score + immutable feature snapshot | P1 |
| GET | `/predictions/history?limit=20` | previous saved predictions | P1/P2 |
| GET | `/experiences/similar?prediction_id=42&limit=5` | earlier resolved cases from the authenticated user's history | P2 |
| GET | `/models/status` | current version, evaluation data, and release monitoring | P1/P3 |
| GET | `/preferences` | local demo user profile | P1 |
| PUT | `/preferences` | update demo risk level | P1 |
| POST | `/portfolios` | create portfolio | P1 |
| GET | `/portfolios/{id}` | holdings and summary | P1 |
| POST | `/portfolios/{id}/holdings` | add holding | P1 |
| PATCH | `/portfolios/{id}/holdings/{holding_id}` | edit quantity/cost | P1 |
| DELETE | `/portfolios/{id}/holdings/{holding_id}` | delete holding | P1 |
| POST | `/portfolios/{id}/analyze` | portfolio risk metrics | P1 |
| POST | `/portfolios/{id}/optimize` | constrained target weights | P1 |
| POST | `/predictions/evaluate` | **local maintainer-only** batch labeling trigger, not public | P2 |
| GET | `/predictions/{id}` | saved record and outcome, if any | P2 |

The model-status response includes `monitoring` with the previous version, latest candidate version and status, last candidate evaluation time, and last release change. Empty fields are null before the corresponding event. Promotion and rollback are local maintainer commands.

## 3. Example payloads (illustrative fake values, NOT actual predictions)

### 3.1 `GET /health`

```json
{"status":"ok","api_version":"v1","mode":"local-demo"}
```

### 3.2 `GET /stocks/AAPL/history?period=1mo`

```json
{
  "ticker":"AAPL", "currency":"USD", "source":"yfinance",
  "period":"1mo", "retrieved_at":"2026-10-19T10:00:00Z",
  "bars":[
    {"session":"2026-10-15","open":100.0,"high":101.0,"low":98.5,"close":99.8,"volume":2500000},
    {"session":"2026-10-16","open":99.8,"high":100.8,"low":99.0,"close":100.2,"volume":2400000}
  ],
  "data_status":"sample"
}
```

**These prices and dates are fabricated fixtures solely to demonstrate JSON structure.** Real API response must say `data_status: "provider"` or `"cached"`, with accurate source and dates.

### 3.3 `GET /stocks/AAPL/analysis`

```json
{
  "ticker": "AAPL",
  "as_of_session": "2026-10-16",
  "target_session": "2026-10-19",
  "source": "sample",
  "last_completed_close": 100.2,
  "currency": "USD",
  "prediction": {
    "direction": "UP",
    "probability_up": 0.62,
    "calibrated": false,
    "model_version": "xgb_v1",
    "model_score_label": "Uncalibrated model probability estimate"
  },
  "technical": {"rsi_14": 54.2, "macd": 0.3},
  "sentiment": {
    "available": false,
    "status": "unavailable",
    "reason": "source_unavailable",
    "label": null,
    "score": null,
    "headline_count": 0,
    "model": null,
    "model_revision": null,
    "as_of_session": "2026-10-16",
    "retrieved_at": null,
    "headlines": []
  },
  "explanation": null,
  "retrieved_at": "2026-10-19T10:00:00Z"
}
```

Sentiment includes an explicit status and controlled reason. Available results include the FinBERT revision, as-of session, retrieval time, publisher, ticker, publication time and per-headline probabilities. The local import accepts headlines from seven days before the official NYSE close through the close itself. XGBoost predictions may include an explanation in log-odds. Unsupported models return `explanation: null`.

`historical_loss_fractions` contains the largest close-to-entry loss in each valid 20-session window that ends by the analysis session. The app combines these fractions with the user's position size, available cash, loss budget, and optional recent sentiment on-device.

### 3.4 `POST /predictions`

Request:

```json
{"ticker":"AAPL","as_of_session":"2026-10-16","save":true}
```

Success `201 Created`:

```json
{
  "id": 42,
  "ticker": "AAPL",
  "as_of_session": "2026-10-16",
  "target_session": "2026-10-19",
  "direction": "UP",
  "probability_up": 0.62,
  "model_version": "xgb_v1",
  "outcome_status": "pending"
}
```

Server computes prediction itself and stores associated input features, as-of close and version. Repeated request for same demo user, ticker, as-of session and model returns the **existing** record to avoid duplicate labeling. A duplicate may return `200` with the same ID, not an extra prediction.

### 3.5 `POST /portfolios`

Request:

```json
{"name":"Practice Portfolio"}
```

Response:

```json
{"id":1,"name":"Practice Portfolio","created_at":"2026-10-19T10:00:00Z"}
```

### 3.6 `POST /portfolios/1/holdings`

Request:

```json
{"ticker":"MSFT","quantity":4.0,"average_cost":300.0}
```

Response:

```json
{"id":10,"portfolio_id":1,"ticker":"MSFT","quantity":4.0,"average_cost":300.0}
```

### 3.7 `POST /portfolios/1/analyze`

Request:

```json
{"lookback_sessions":252,"annualization_factor":252}
```

Response:

```json
{
  "portfolio_id":1,
  "data_status":"sample",
  "as_of_session":"2026-10-16",
  "lookback_sessions":252,
  "annualized_volatility_estimate":0.24,
  "max_weight":0.55,
  "sector_concentration":null,
  "holdings":[{"ticker":"MSFT","current_weight":0.55},{"ticker":"AAPL","current_weight":0.45}],
  "warnings":["Risk depends on the observed historical sample and excludes taxes and trading costs."]
}
```

Do not show sector concentration as if calculated when reliable sector mapping is unavailable.

### 3.8 `POST /portfolios/1/optimize`

Request:

```json
{"method":"min_volatility","max_single_asset_weight":0.7,"long_only":true,"lookback_sessions":252}
```

Response:

```json
{
  "portfolio_id":1,
  "status":"optimal",
  "current_weights":{"MSFT":0.55,"AAPL":0.45},
  "suggested_weights":{"MSFT":0.50,"AAPL":0.50},
  "current_annualized_volatility_estimate":0.24,
  "suggested_annualized_volatility_estimate":0.23,
  "warnings":["Hypothetical allocation only. Historical risk estimates are uncertain."]
}
```

If optimization fails, use `status: "infeasible"` with a reason and no suggested weights. Enforce sum-to-one, `0 <= weight <= max`, and `number_of_holdings * max_weight >= 1` for feasibility.

## 4. Contract ownership

- **Developer A:** stock endpoints, stock analysis/visualization, TypeScript response types.
- **Developer B:** preference, portfolio and model endpoints, SQLite repository types.
- **Joint:** prediction persistence behavior, errors, versioning and integration tests.

## 5. Open decisions to sign off

- How stock symbols/exchanges are restricted in MVP (US stocks recommended for free-data consistency).
- Whether historical price returns use auto-adjusted prices for both training and inference.
- Whether users can hold cash; if so add separate cash balance and update optimizer rules.
- Quote cache freshness and retriable error policy.
- How one demo user's identity is represented on a LAN-only API.

## 6. Authentication and Admin Contracts (D-11)

Approved scope expansion ([D-11](decisions/D-11-authentication-and-admin.md)) adds bearer-token authentication (`Authorization: Bearer <access_token>`) and role-based administrator endpoints under `/api/v1`:

| Method & Path | Access | Summary |
|---|---|---|
| `POST /auth/register` | Public | Create user (`full_name`, `email`, `password`), default preferences + portfolio, and return `AuthResponse` (`201`) |
| `POST /auth/login` | Public | Verify credentials (throttled after 5 failures / 15m) and return `AuthResponse` (`200`) |
| `POST /auth/logout` | Bearer | Revoke current `auth_sessions` JTI (`204`) |
| `GET /auth/me` | Bearer | Return current `UserPublic` profile (`200`) |
| `PATCH /auth/me` | Bearer | Update `full_name` (`200`) |
| `POST /auth/change-password` | Bearer | Verify `current_password`, update hash, revoke other sessions (`204`) |
| `GET /admin/stats` | Admin | Platform totals, active/disabled users, live sessions, workspace counts (`200`) |
| `GET /admin/users` | Admin | List/filter users (`search`, `role`, `status`) with workspace & session counts (`200`) |
| `GET /admin/users/{id}` | Admin | Single user summary (`200`) |
| `PATCH /admin/users/{id}` | Admin | Update `role` (`user`/`admin`) or `is_active` (revokes sessions when disabled; prevents self-lockout and removing the last admin) (`200`) |
| `DELETE /admin/users/{id}` | Admin | Delete non-self user and cascade workspace rows (`204`) |

