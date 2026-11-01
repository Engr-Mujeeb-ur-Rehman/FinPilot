# FinPilot — Implementation Roadmap

## Solo execution mode

The Developer A/Developer B split below is preserved as the responsibility map.
Because this project is currently being completed by one developer, the same
developer performs both assignments in sequence, reviews each half against the
other half, integrates the work, runs the phase tests, and updates the
documentation before advancing. No planned responsibility is skipped.

## 1. Team Working Strategy

This project will **not** use a permanent Frontend Developer / Backend Developer split.

Instead, both team members will work through the project **phase by phase**.

For every phase:

1. Divide that phase into two parts.
2. Developer A completes one part.
3. Developer B completes the other part.
4. Both review each other's work.
5. Integrate both parts.
6. Test the phase together.
7. Only after the phase is stable, move to the next phase.

This ensures that both developers gain practical knowledge of:
- Frontend
- Backend
- Database
- Machine Learning
- NLP
- Portfolio Analysis
- Adaptive Learning
- Testing
- Deployment

The goal is that **either person should be able to explain the whole system in the viva**.

---

# 2. Core Team Rule

Use this pattern for every module:

```text
PHASE
  ↓
Split Work Between A and B
  ↓
Developer A Builds Part A
Developer B Builds Part B
  ↓
Cross Review
  ↓
Integration
  ↓
Testing
  ↓
Documentation Update
  ↓
Move to Next Phase
```

Do not let one person stay only on mobile and the other stay only on AI/backend.

---

# 3. Priority Order

## P0 — Foundation
Must be completed first.

- Requirements
- WORKFLOW.md
- .planning/ROADMAP.md
- Repository structure
- Git workflow
- API contracts
- Database schema
- Frontend wireframes
- Data pipeline test
- Baseline model design

## P1 — Core MVP
Required for a working system.

- Mobile app shell
- FastAPI backend
- Stock search
- Historical chart
- Technical indicators
- Prediction
- Confidence score
- SQLite persistence
- Portfolio creation
- Portfolio risk
- Portfolio optimization
- Mobile/backend integration

## P2 — Advanced AI
Add after MVP works.

- FinBERT
- SHAP
- Prediction history
- Outcome evaluation
- Model metrics
- Model versioning
- FAISS

## P3 — Adaptive Learning & Final Polish
Last phase.

- Candidate retraining
- Champion/challenger comparison
- Drift/performance monitoring
- UI polish
- Caching
- Final testing
- Demo preparation

---

# 4. Recommended Repository Structure

```text
FinPilot/
│
├── README.md
├── .planning/ROADMAP.md
├── WORKFLOW.md
├── .gitignore
│
├── docs/
│   ├── SRS.md
│   ├── architecture.md
│   ├── api-contracts.md
│   ├── database-schema.md
│   ├── model-card.md
│   └── testing-.planning/ROADMAP.md
│
├── mobile/
│   ├── app/
│   ├── components/
│   ├── features/
│   ├── services/
│   ├── hooks/
│   ├── types/
│   ├── utils/
│   ├── constants/
│   ├── assets/
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── ml/
│   │   ├── portfolio/
│   │   ├── sentiment/
│   │   └── db/
│   ├── tests/
│   └── requirements.txt
│
├── ml/
│   ├── notebooks/
│   ├── training/
│   ├── evaluation/
│   ├── artifacts/
│   └── datasets/
│
├── data/
│   ├── raw/
│   ├── processed/
│   └── sample/
│
└── scripts/
    ├── seed_db.py
    ├── evaluate_predictions.py
    └── retrain_model.py
```

---

# 5. PHASE 0 — Documentation and Design

**Priority: P0**

## Developer A
- Draft mobile user flow.
- Draft frontend screen list.
- Draft API request/response examples.
- Create first version of wireframes.

## Developer B
- Draft backend system flow.
- Draft database schema.
- Draft ML training flow.
- Draft adaptive learning flow.

## Joint Work
- Review WORKFLOW.md.
- Review .planning/ROADMAP.md.
- Finalize MVP scope.
- Finalize architecture.
- Finalize naming conventions.
- Finalize Git rules.

## Completion Rule
Do not begin implementation until both developers agree on:
- screen list,
- endpoint list,
- table list,
- feature list,
- ML target,
- development order.

---

# 6. PHASE 1 — Project Setup

**Priority: P0**

## Developer A
- Create React Native Expo TypeScript project.
- Add folder structure.
- Add navigation package.
- Create theme/constants structure.

## Developer B
- Create FastAPI project.
- Create virtual environment.
- Create backend folder structure.
- Add `/health` endpoint.
- Configure CORS.

## Cross Work
- Developer A reviews FastAPI structure.
- Developer B runs the Expo app and reviews mobile structure.

## Integration
Connect:

```text
React Native App
      ↓
GET /health
      ↓
FastAPI
```

## Completion Rule
Both developers must be able to:
- run the mobile app,
- run FastAPI,
- connect the phone to the laptop backend.

---

# 7. PHASE 2 — Frontend UI Development

**Priority: P1**

Both developers now work on frontend.

Do not move to backend features until the basic frontend structure is complete.

## Developer A — Screen Set A

Build:

### 1. Splash Screen
- FinPilot logo
- App name
- Loading state

### 2. Onboarding Screen
- App purpose
- AI prediction explanation
- Risk disclaimer

### 3. Home Screen
- Search bar
- Watchlist placeholder
- Portfolio summary
- Recent prediction cards

### 4. Stock Detail Screen
- Stock header
- Price
- Chart placeholder
- Prediction card
- Sentiment card
- Risk card
- Explanation section

---

## Developer B — Screen Set B

Build:

### 5. Markets Screen
- Search ticker
- Recent searches
- Stock list/cards

### 6. Portfolio Screen
- Portfolio summary
- Holdings list
- Add holding form
- Allocation chart placeholder
- Risk analysis section
- Optimization button

### 7. Insights Screen
- Prediction history
- Accuracy summary
- Correct/incorrect chart
- Model status
- Learning status

### 8. Profile/Settings Screen
- Risk preference
- Investment horizon
- App settings
- Disclaimer

---

## Cross Review

Developer A reviews Developer B screens.

Developer B reviews Developer A screens.

Review:
- spacing,
- navigation,
- component reuse,
- naming,
- TypeScript types,
- loading state,
- empty state,
- error state.

---

## Integration

Join all screens into one navigation system.

Recommended bottom tabs:

```text
Home
Markets
Portfolio
Insights
Profile
```

## Completion Rule

All screens must work with **mock data** first.

Do not wait for backend to make the frontend usable.

---

# 8. PHASE 3 — Shared Frontend Components

**Priority: P1**

Both developers continue working on frontend.

## Developer A
Build reusable:
- StockCard
- PredictionCard
- ConfidenceBadge
- PriceChart container
- LoadingState
- ErrorState

## Developer B
Build reusable:
- PortfolioHoldingCard
- RiskBadge
- SentimentCard
- MetricCard
- EmptyState
- SectionHeader

## Joint Integration
Refactor screens to use shared components.

## Completion Rule
Avoid duplicated UI code before moving on.

---

# 9. PHASE 4 — Backend API Foundation

**Priority: P1**

Now both developers work on backend.

## Developer A — API Group A

Implement:

```text
GET /health
GET /stocks/{ticker}
GET /stocks/{ticker}/history
GET /predictions/{ticker}
```

Responsibilities:
- request validation,
- response schemas,
- error handling.

---

## Developer B — API Group B

Implement:

```text
POST /portfolios
GET /portfolios/{id}
POST /portfolios/{id}/holdings
GET /predictions/history
GET /models/status
```

Responsibilities:
- request validation,
- response schemas,
- error handling.

---

## Cross Review

Developer A tests Developer B endpoints.

Developer B tests Developer A endpoints.

## Completion Rule

All endpoints must:
- return consistent JSON,
- handle invalid input,
- have basic tests.

---

# 10. PHASE 5 — Database Development

**Priority: P0/P1**

Both developers work directly on database implementation.

## Developer A — Database Set A

Implement tables/models/repositories for:

### users
```text
id
name
created_at
```

### user_preferences
```text
id
user_id
risk_level
investment_horizon
created_at
updated_at
```

### portfolios
```text
id
user_id
name
created_at
```

### portfolio_holdings
```text
id
portfolio_id
ticker
quantity
average_price
```

---

## Developer B — Database Set B

Implement tables/models/repositories for:

### predictions
```text
id
ticker
prediction_date
target_date
predicted_direction
probability
confidence
model_version
feature_snapshot
created_at
```

### prediction_outcomes
```text
id
prediction_id
actual_direction
actual_return
correct
evaluated_at
```

### model_versions
```text
id
name
version
status
artifact_path
created_at
```

### model_metrics
```text
id
model_version_id
accuracy
precision
recall
f1
backtest_return
created_at
```

### experiences
```text
id
prediction_id
vector_reference
created_at
```

---

## Cross Work

Developer A writes at least one test for Developer B tables.

Developer B writes at least one test for Developer A tables.

## Completion Rule

Both must know:
- relationships,
- CRUD operations,
- why each table exists.

---

# 11. PHASE 6 — Market Data and Preprocessing

**Priority: P0/P1**

Both developers now work on data processing.

## Developer A

Implement:
- ticker validation,
- `get_stock_history()`,
- missing-value handling,
- date normalization,
- daily return,
- SMA 10,
- SMA 20,
- SMA 50.

## Developer B

Implement:
- `get_latest_quote()`,
- EMA 12,
- EMA 26,
- RSI,
- MACD,
- Bollinger Bands,
- volatility,
- momentum,
- volume change.

## Joint Work

Merge into:

```text
feature_engineering.py
```

## Important Rule

No future leakage.

Target:

```text
1 = next closing price > current closing price
0 = next closing price <= current closing price
```

## Completion Rule

Both developers inspect the final training dataset together.

---

# 12. PHASE 7 — Model Training

**Priority: P0/P1**

Both developers train models.

## Developer A

Train:
- Logistic Regression
- Random Forest

Tasks:
- preprocessing,
- chronological train/test split,
- evaluation,
- confusion matrix,
- results table.

---

## Developer B

Train:
- XGBoost

Tasks:
- preprocessing,
- TimeSeriesSplit,
- hyperparameter experiments,
- evaluation,
- save artifact.

---

## Joint Comparison

Compare:

```text
Logistic Regression
vs
Random Forest
vs
XGBoost
```

Metrics:
- Accuracy
- Precision
- Recall
- F1
- Confusion Matrix

## Cross Knowledge

Developer A must understand XGBoost pipeline.

Developer B must understand Logistic Regression and Random Forest results.

## Completion Rule

Select an active model only after joint evaluation.

---

# 13. PHASE 8 — Prediction Backend

**Priority: P1**

Both developers work on prediction logic.

## Developer A

Implement:
- model loading,
- input feature construction,
- prediction direction,
- probability output.

## Developer B

Implement:
- confidence classification,
- model version inclusion,
- prediction persistence,
- response schema.

## Integration

```text
Ticker
 ↓
Market Data
 ↓
Feature Engineering
 ↓
Model
 ↓
Probability
 ↓
Confidence
 ↓
Save Prediction
 ↓
Return Response
```

## Completion Rule

Prediction must work from API before connecting to mobile.

---

# 14. PHASE 9 — Mobile ↔ Backend Integration

**Priority: P1**

Both developers return to frontend integration.

## Developer A

Connect:
- Home search
- Stock Detail
- Historical chart
- Prediction card

## Developer B

Connect:
- Markets search
- Prediction history
- Model status
- Profile preferences

## Cross Testing

Each developer tests the other developer's API integration.

## Completion Rule

A real prediction must appear on the Android phone.

---

# 15. PHASE 10 — Portfolio Analysis

**Priority: P1**

Both developers work on portfolio features.

## Developer A

Backend:
- expected return,
- asset returns,
- covariance matrix,
- correlation matrix.

Frontend:
- correlation display,
- risk metric cards.

## Developer B

Backend:
- portfolio volatility,
- concentration score,
- diversification score.

Frontend:
- risk summary,
- diversification summary.

## Integration

Create:

```text
POST /portfolios/{id}/analyze
```

## Completion Rule

The mobile app displays actual portfolio risk calculations.

---

# 16. PHASE 11 — Portfolio Optimization

**Priority: P1**

Both developers work on optimization.

## Developer A

Implement:
- optimization constraints,
- weights sum to 1,
- max allocation rule,
- input validation.

## Developer B

Implement:
- SciPy optimization objective,
- suggested weights,
- current vs suggested risk,
- optimizer error handling.

## Frontend Split

Developer A:
- current allocation chart.

Developer B:
- suggested allocation chart.

## Completion Rule

User can compare:

```text
Current Portfolio
vs
Suggested Portfolio
```

---

# 17. PHASE 12 — FinBERT Sentiment

**Priority: P2**

Both developers work on NLP.

## Developer A

Implement:
- news data preparation,
- headline cleaning,
- FinBERT tokenizer,
- sentiment label extraction.

## Developer B

Implement:
- probability extraction,
- multi-headline aggregation,
- caching,
- sentiment API response.

## Joint Evaluation

Test:
- positive headline,
- negative headline,
- neutral headline.

## Frontend Split

Developer A:
- sentiment card.

Developer B:
- news sentiment details section.

## Completion Rule

Stock analysis response contains sentiment.

---

# 18. PHASE 13 — Combined Model

**Priority: P2**

Both developers work on model comparison.

## Developer A

Train:
- technical-only model.

## Developer B

Train:
- technical + sentiment model.

## Joint Comparison

Compare:
- Accuracy
- Precision
- Recall
- F1
- Backtesting behavior

## Completion Rule

Use the combined model only if results justify it.

---

# 19. PHASE 14 — Explainable AI

**Priority: P2**

Both developers work on SHAP.

## Developer A

Implement:
- SHAP values,
- top positive contributors,
- top negative contributors.

## Developer B

Implement:
- convert SHAP values into simple explanation text,
- API response,
- explanation error handling.

## Frontend Split

Developer A:
- feature importance list.

Developer B:
- "Why this prediction?" explanation card.

## Completion Rule

A prediction must include a human-readable explanation.

---

# 20. PHASE 15 — Prediction History and Outcome Evaluation

**Priority: P2**

Both developers work on feedback data.

## Developer A

Implement:
- query predictions whose target date has passed,
- fetch actual market outcome,
- determine actual direction.

## Developer B

Implement:
- correct/incorrect comparison,
- actual return,
- model accuracy update,
- metrics persistence.

## Frontend Split

Developer A:
- prediction history list.

Developer B:
- accuracy and performance cards.

## Completion Rule

The app can show whether previous predictions were correct.

---

# 21. PHASE 16 — FAISS Historical Experience Memory

**Priority: P2**

Both developers work on memory retrieval.

## Developer A

Implement:
- select features for experience vector,
- normalize vector,
- build FAISS index.

## Developer B

Implement:
- similarity search,
- retrieve historical outcomes,
- summarize similar-case results.

## Frontend Split

Developer A:
- similar-case count.

Developer B:
- historical outcome summary.

## Completion Rule

Example output:

```text
30 similar historical situations found.
19 moved UP.
11 moved DOWN.
```

---

# 22. PHASE 17 — Adaptive Retraining

**Priority: P3**

Both developers work on the self-learning mechanism.

## Developer A

Implement:
- retraining trigger,
- collect new labeled examples,
- prepare candidate training dataset,
- candidate model training.

## Developer B

Implement:
- candidate validation,
- backtesting comparison,
- promotion/rejection rule,
- model version storage.

## Joint Review

No new model may become active automatically without passing agreed validation rules.

## Completion Rule

System supports:

```text
Active
Previous
Candidate
Rejected
```

model statuses.

---

# 23. PHASE 18 — Model Monitoring UI

**Priority: P3**

Both developers work on mobile monitoring screens.

## Developer A

Build:
- accuracy card,
- F1 card,
- correct vs incorrect chart,
- evaluated predictions count.

## Developer B

Build:
- current model version,
- previous version,
- candidate status,
- last retraining,
- learning status.

## Completion Rule

Insights screen explains how the model is performing over time.

---

# 24. PHASE 19 — Testing

**Priority: P1 before final submission**

Both developers test all areas.

## Developer A

Primary:
- frontend tests,
- navigation,
- UI validation,
- mobile error states.

Secondary:
- backend API tests.

## Developer B

Primary:
- backend tests,
- ML tests,
- database tests.

Secondary:
- frontend interaction tests.

## Cross Rule

Developer A must test at least 3 backend endpoints.

Developer B must test at least 3 frontend flows.

---

# 25. PHASE 20 — Final Integration and Demo

Both developers work together.

## Developer A

Primary:
- mobile demo flow,
- UI polish,
- final screen consistency.

## Developer B

Primary:
- backend stability,
- model artifacts,
- database/demo data.

## Cross Responsibilities

Developer A must explain:
- ML training,
- database,
- adaptive learning.

Developer B must explain:
- mobile navigation,
- UI flow,
- frontend API integration.

---

# 26. Suggested 7-Week Work Schedule

## Week 1
Documentation + setup

A:
- mobile workflow
- wireframes
- Expo setup

B:
- backend workflow
- DB schema
- FastAPI setup

Joint:
- integration

---

## Week 2
Frontend + backend foundation

A:
- Splash
- Onboarding
- Home
- Stock Detail
- first API group

B:
- Markets
- Portfolio
- Insights
- Profile
- second API group

Joint:
- frontend integration
- API integration

---

## Week 3
Database + market data + features

A:
- user/portfolio tables
- half technical indicators

B:
- prediction/model tables
- second half technical indicators

Joint:
- processed dataset

---

## Week 4
ML + prediction + mobile integration

A:
- Logistic Regression
- Random Forest
- prediction logic part A

B:
- XGBoost
- prediction logic part B

Joint:
- show real prediction on phone

---

## Week 5
Portfolio + sentiment

A:
- returns/correlation
- portfolio UI part A
- FinBERT preprocessing

B:
- volatility/diversification
- portfolio UI part B
- sentiment aggregation

Joint:
- portfolio + sentiment integration

---

## Week 6
Explainability + learning

A:
- SHAP calculations
- prediction outcome lookup
- FAISS vector/index

B:
- SHAP text explanation
- metric updates
- FAISS retrieval

Joint:
- adaptive retraining

---

## Week 7
Testing + polish

A:
- mobile tests
- UI polish
- presentation flow

B:
- backend/ML tests
- performance fixes
- model packaging

Joint:
- complete demo
- documentation
- viva preparation

---

# 27. First Tasks to Start Now

Follow this exact order:

## Step 1
Both read and approve:
- WORKFLOW.md
- .planning/ROADMAP.md

## Step 2
Create:
```text
main
develop
```

branches.

## Step 3
Developer A:
create Expo TypeScript mobile project.

Developer B:
create FastAPI backend.

## Step 4
Swap and review each other's setup.

## Step 5
Connect Expo app to FastAPI `/health`.

## Step 6
Both build frontend screens using mock data.

Developer A:
- Splash
- Onboarding
- Home
- Stock Detail

Developer B:
- Markets
- Portfolio
- Insights
- Profile

## Step 7
Merge and test frontend.

## Step 8
Both build backend endpoints.

## Step 9
Both build database modules.

## Step 10
Both build feature engineering.

## Step 11
Both train different ML models.

## Step 12
Integrate model with API.

## Step 13
Display real prediction on phone.

Only after this stable end-to-end flow should the team build:
- portfolio optimization,
- FinBERT,
- SHAP,
- FAISS,
- adaptive retraining.

---

# 28. Final Team Principle

The team should work **horizontally across the project**, not vertically by permanent specialization.

Correct:

```text
Frontend
  A half + B half
      ↓
Backend
  A half + B half
      ↓
Database
  A half + B half
      ↓
ML
  A half + B half
      ↓
Portfolio
  A half + B half
      ↓
NLP
  A half + B half
      ↓
Adaptive Learning
  A half + B half
```

Avoid:

```text
Developer A = only frontend
Developer B = only backend/AI
```

By the end, both developers should have written code in every major area of FinPilot.
