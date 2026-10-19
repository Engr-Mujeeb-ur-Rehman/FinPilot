# Software Requirements Specification (SRS)

**System:** FinPilot — Adaptive AI-Based Financial Decision Support and Portfolio Risk Optimization System  
**Version:** 0.1 (P0 draft)  
**Audience:** two-person AI course development team, instructor, reviewers  
**Status:** Proposed — not implemented or verified.

## 1. Purpose and scope

FinPilot is an Android-first educational decision-support app for beginning retail investors. It visualizes historical/delayed stock data, estimates the next trading-session price **direction** (UP/DOWN) as a probability, offers technical/news context when data exists, helps users see portfolio concentration and suggests constrained portfolio weights. It records predictions to support later comparison with completed outcomes and controlled model replacement.

### 1.1 Out of scope

Real-money execution, brokerage accounts, paid quotes, guaranteed financial advice/returns, high-frequency/intraday systems, algorithmic trading, live news guarantees, production-grade multi-tenant identity/authentication, payment processing, investing with leverage/options.

### 1.2 User roles

- **Demo user / investor:** enters symbol, preferences and holdings; views analysis and historical prediction performance.
- **Developer/model maintainer:** executes offline training/evaluation, reviews candidates and can restore an older model; does not manage user brokerage accounts.

**MVP identity:** local single-user demo profile. Multi-user authentication is **not** included unless explicitly approved as a scope expansion. Do not expose personal portfolio data over a public unauthenticated backend.

## 2. Functional requirements

| ID | Priority | Requirement | Acceptance evidence |
|---|---|---|---|
| FR-01 | P1 | User can open app and navigate Home, Markets, Portfolio, Insights, Profile | navigation demonstration |
| FR-02 | P1 | User can set conservative/moderate/aggressive risk preference | value saved and reloaded |
| FR-03 | P1 | User can search a valid stock ticker | stock summary and timestamp shown |
| FR-04 | P1 | System retrieves available OHLCV for selected stock | chronological bars visible or explicit failure |
| FR-05 | P1 | Mobile shows historical price chart and at least 3 indicators | chart renders with unit/date labels |
| FR-06 | P1 | System calculates versioned technical feature vector | unit tests with known examples |
| FR-07 | P1 | Model returns UP/DOWN probability for next completed trading session | result includes as_of/target/model version |
| FR-08 | P1 | System stores a user-requested prediction snapshot | record retrievable after restart |
| FR-09 | P1 | User can create portfolio/add/edit/remove holdings | SQLite CRUD verified |
| FR-10 | P1 | System calculates portfolio covariance, volatility and concentration | numerical tests |
| FR-11 | P1 | Optimizer suggests valid long-only weights under constraints | weight sum and bounds verified |
| FR-12 | P1 | App shows before/after risk; never implies improvement is guaranteed | comparison view |
| FR-13 | P1 | App shows loading, empty, invalid ticker, stale data and API-offline states | manual device tests |
| FR-14 | P2 | FinBERT classifies available dated financial headlines | score/label and source timestamp shown |
| FR-15 | P2 | Historical news features never use future-published headlines | point-in-time alignment test |
| FR-16 | P2 | System offers SHAP-based top feature contributions | explanation attached to model version |
| FR-17 | P2 | Matured predictions are compared to observed subsequent session close | outcome matching test |
| FR-18 | P2 | Accuracy/F1/version history based only on resolved outcomes | reproducible metrics |
| FR-19 | P2 | Historical similar cases can be retrieved via FAISS | similarity search demo and leakage check |
| FR-20 | P3 | New labeled cases may trigger candidate retraining | trigger test |
| FR-21 | P3 | Candidate promoted only after predefined chronological evaluation thresholds | accept/reject test |
| FR-22 | P3 | Previous model artifact can be restored | rollback exercise |
| FR-23 | P1 | Mobile displays educational disclaimer and quote timestamp | UI inspection |

## 3. Key use cases

### UC-01 — Analyze one stock

**Actor:** demo investor. **Precondition:** backend accessible and sample/live history available.  
**Flow:** Search ticker → validate → fetch completed OHLCV bars → engineer features → load model → score → optionally add sentiment/SHAP → return time-stamped result → render chart/prediction.  
**Alternate:** invalid symbol (validation error); offline (retry/sample-state); insufficient history (analysis unavailable with reason); sentiment absent (mark unavailable).  
**Postcondition:** request result visible; when user explicitly saves a prediction, it is persisted.

### UC-02 — Analyze/optimize a portfolio

Create portfolio → enter ticker and quantity or target weight → retrieve aligned histories → compute covariances, concentration, current volatility → apply explicit long-only constraints → return suggested allocation and caveats. Empty or incomplete portfolios yield specific errors, not invented risk numbers.

### UC-03 — Evaluate prediction outcomes

Once target session completes and official/completed bar is available: associate the stored as-of close with target close → compute realized direction → persist outcome once (idempotently) → update model metrics. Prevent duplicate and premature evaluation.

### UC-04 — Promote candidate model

Detect sufficient labeled observations or operator request → create candidate from training-only data → run walk-forward validation and untouched test/backtest → compare required metrics and risk guards → approve or reject → keep full version/rollback history.

## 4. Non-functional requirements

| ID | Area | Requirement |
|---|---|---|
| NFR-01 | Cost | No paid API is required for MVP demonstration |
| NFR-02 | Platform | Android phone with Expo Go; laptop hosts FastAPI on LAN |
| NFR-03 | Performance | Cached stock summary target under 3 s on LAN for typical demo; benchmark rather than guarantee; ML-heavy tasks offline |
| NFR-04 | Reliability | Clear retry/recovery states for disconnected API and missing market/news data |
| NFR-05 | Data integrity | SQLite foreign keys enabled, transactions for multi-row updates, uniqueness for prediction outcomes |
| NFR-06 | Security | LAN-only demo; do not publicly expose unauthenticated backend or personal holdings; CORS is not authentication |
| NFR-07 | Privacy | Avoid collecting real identifying/financial account data; provide delete/reset-demo option |
| NFR-08 | Maintainability | Independent API services, shared typed schemas, modular feature pipeline, Git-reviewed changes |
| NFR-09 | Model reproducibility | Persist data date range, feature schema/hash, algorithm, random seed, training code revision and metrics |
| NFR-10 | Accessibility | Readable typography, >=44px tap targets, contrast and non-color-only status cues |
| NFR-11 | Accuracy transparency | Explain likelihood is model estimate, not calibrated unless tested; show validation results, timestamp and disclaimer |
| NFR-12 | Data provenance | Source, refresh time, trading session, and limitations recorded; no unsupported claim of live quotations |
| NFR-13 | Offline fallback | App can show clearly labeled sample data or a useful offline state; no fabricated live output |

## 5. External interfaces

- **Mobile UI:** Expo/React Native with typed request/response models and bottom tabs.
- **Backend API:** versioned FastAPI JSON; `docs/api-contracts.md` is authoritative after sign-off.
- **Stock data:** historical/delayed `yfinance` fetch, cached locally; provider reliability/terms must be confirmed for intended use.
- **News:** dated financial-headline dataset or publicly available source with permitted usage, treated as optional.
- **Local storage:** SQLite for app/history/meta; FAISS for optional local nearest-neighbor index.
- **Model artifacts:** joblib/Python environment only from trusted locally produced artifacts; no loading untrusted pickle files.

## 6. Data and prediction semantics

- Training inputs limited to data observable by the **as-of completed trading session**.
- Label: `1` if next completed trading-session adjusted comparable close > current comparable close; else `0`. Decide split/corporate-action policy before training.
- No random time-series shuffle. Fit transforms only on training data. For multiple tickers split by **date across all tickers** and embargo overlapping label windows when needed.
- News is optional unless a genuinely timestamp-aligned historical corpus exists. If not available, technical-only model is the valid baseline.
- Predicted probability should be described as an **uncalibrated model score** until probability calibration is measured.
- Risk calculations and optimization must disclose history window, frequency and assumptions; covariance estimates are unstable.

## 7. UI requirements

See `docs/frontend-spec.md` for detailed screens, theme, hierarchy, interactions, and all empty/error/loading states. Navigation: **Home / Markets / Portfolio / Insights / Profile**, with Stock Detail and Add Holding as nested routes.

## 8. Acceptance and release

- **P0:** check `docs/P0_CHECKLIST.md` and sign off unresolved decisions.
- **P1 MVP:** phone → API → historical data → trained model → displayed prediction → SQLite; portfolio create/analyze/optimize flow works.
- **P2:** supplementary features demonstrated without leakage or fake data.
- **P3:** versioned retraining reproducibly promotes or rejects candidate and supports rollback.

## 9. Known risks and mitigations

| Risk | Mitigation |
|---|---|
| Free data disappears or throttles | Cache, retries, clearly labeled offline sample, never promise live |
| Historical headline coverage missing | Make sentiment optional; evaluate technical-only model honestly |
| Training leakage | Chronological splits, `as_of` constraints, test boundary checks |
| Marginal/below-chance stock predictability | Report negative results; emphasize risk tools and explanation |
| Highly correlated portfolio | Bound max weight, warn concentration, expose assumptions |
| Local SQLite in publicly deployed server | Keep LAN-only; add authentication/data isolation before public release |
| Model drift or unstable retrain | Candidate/active separation, promotion rules, rollback |

## 10. Sign-off

Document owner(s): Developer A and Developer B.  
Review status: **Pending — do not mark approved until both have reviewed.**
