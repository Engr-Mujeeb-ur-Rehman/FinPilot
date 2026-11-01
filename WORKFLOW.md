# WORKFLOW.md — FinPilot System and Team Workflow

**Status:** P0 proposed workflow; review before implementation.  
**Source scope:** `docs/PROJECT_PROPOSAL.md`.

## 1. End-user path

```mermaid
flowchart TD
    A[Open FinPilot mobile app] --> B[Select risk preference]
    B --> C{Choose action}
    C --> D[Search stock]
    C --> E[Open portfolio]
    D --> F[Historical stock chart and AI analysis]
    E --> G[Add holdings and analyze risk]
    G --> H[Request suggested allocation]
    F --> I[Prediction, likelihood, and explanation]
    H --> I2[Current vs suggested allocation and risk]
    I --> J[Save prediction and timestamp]
    I2 --> K[Display non-trading guidance]
    classDef entry fill:#DBEAFE,stroke:#2563EB,color:#172554;
    classDef ai fill:#EDE9FE,stroke:#7C3AED,color:#2E1065;
    classDef risk fill:#FFEDD5,stroke:#EA580C,color:#7C2D12;
    classDef out fill:#DCFCE7,stroke:#16A34A,color:#14532D;
    class A,B,C,D,E entry;
    class F,I,J ai;
    class G,H risk;
    class I2,K out;
```

## 2. Processing and serving pipeline

```mermaid
flowchart TD
  U[Mobile request] --> API[FastAPI validation]
  API --> STOCK[yfinance historical OHLCV]
  STOCK --> CLEAN[Clean, align, calculate technical indicators]
  API --> NEWS[Available dated headlines / offline sample]
  NEWS --> NLP[FinBERT scoring, if available]
  CLEAN --> FUSION[Feature vector]
  NLP --> FUSION
  FUSION --> MODEL[Versioned ML model: probability of UP]
  MODEL --> XAI[Optional SHAP contributions]
  MODEL --> LOG[(SQLite: prediction and model version)]
  API --> PORT[Portfolio holdings and risk tolerance]
  STOCK --> RISK[Returns, covariance and correlation]
  PORT --> RISK
  RISK --> OPT[SciPy optimization under constraints]
  MODEL --> RESPONSE[Typed API response with timestamps]
  XAI --> RESPONSE
  OPT --> RESPONSE
  RESPONSE --> UI[Mobile charts, cards and explanations]
  classDef data fill:#DBEAFE,stroke:#2563EB,color:#172554;
  classDef ai fill:#EDE9FE,stroke:#7C3AED,color:#2E1065;
  classDef risk fill:#FFEDD5,stroke:#EA580C,color:#7C2D12;
  classDef out fill:#DCFCE7,stroke:#16A34A,color:#14532D;
  class U,API,STOCK,CLEAN,NEWS,PORT,LOG data;
  class NLP,FUSION,MODEL,XAI ai;
  class RISK,OPT risk;
  class RESPONSE,UI out;
```

**Important:** Market/technical and sentiment processing are **parallel inputs** to feature fusion, not a single serial transformation. Portfolio calculations are a **separate branch**; stock prediction can run without a portfolio.

## 3. Adaptive model lifecycle

```mermaid
flowchart TD
    A[Predictions saved with completed-bar as_of and target session] --> B[Next target session completes]
    B --> C[Retrieve actual outcome safely]
    C --> D[Log correct / incorrect and realized direction]
    D --> E[Monitor metrics and fresh labeled sample count]
    E --> F{Enough new data / retrain trigger?}
    F -- No --> G[Keep active model]
    F -- Yes --> H[Train candidate model]
    H --> I[Walk-forward validation and cost-aware backtest]
    I --> J{Pass pre-agreed promotion thresholds?}
    J -- No --> K[Reject candidate; keep active model]
    J -- Yes --> L[Version artifact and promote candidate]
    L --> M[Future predictions use new version]
    classDef data fill:#DBEAFE,stroke:#2563EB,color:#172554;
    classDef ai fill:#EDE9FE,stroke:#7C3AED,color:#2E1065;
    classDef out fill:#DCFCE7,stroke:#16A34A,color:#14532D;
    classDef caution fill:#FEF3C7,stroke:#D97706,color:#78350F;
    class A,B,C,D,E data;
    class F,J caution;
    class H,I ai;
    class G,K,L,M out;
```

- Avoid retraining after one outcome; thresholds are **configurable hypotheses**, not guarantees.
- The latest model is not necessarily better. Keep rollback metadata and old artifacts.
- FAISS similarity lookup is an optional P2 *retrieval aid*, not continuous gradient/model training and not a verified probability by itself.

## 4. Team workflow — both participate in every phase

```mermaid
flowchart TD
    F[Select shared phase: Frontend / API / Database / ML / etc.] --> S[Split independent subtasks A and B]
    S --> A[Developer A implements half]
    S --> B[Developer B implements half]
    A --> RA[Developer B reviews A]
    B --> RB[Developer A reviews B]
    RA --> I[Integrate on develop]
    RB --> I
    I --> T[Run agreed acceptance tests]
    T --> Q{All checks pass?}
    Q -- No --> S
    Q -- Yes --> D[Update docs and move to next phase]
    classDef work fill:#DBEAFE,stroke:#2563EB,color:#172554;
    classDef review fill:#EDE9FE,stroke:#7C3AED,color:#2E1065;
    classDef gate fill:#FEF3C7,stroke:#D97706,color:#78350F;
    classDef done fill:#DCFCE7,stroke:#16A34A,color:#14532D;
    class F,S,A,B work;
    class RA,RB,I,T review;
    class Q gate;
    class D done;
```

### Solo execution override

When one developer owns the project, preserve both assigned workstreams but
execute them sequentially:

1. Complete Developer A's assignment.
2. Complete Developer B's assignment.
3. Perform the cross-review as a self-review against the requirements and
   acceptance tests.
4. Integrate both parts.
5. Run the phase tests and update documentation.

This changes staffing, not scope or quality gates.

## 5. Before coding: P0 decision sequence

1. **Confirm MVP scope and constraints** (`docs/SRS.md`).
2. **Agree on screen designs and navigation** (`docs/frontend-spec.md`).
3. **Agree on API endpoints, errors and JSON** (`docs/api-contracts.md`).
4. **Agree on entities, relationships and model-history schema** (`docs/database-schema.md`).
5. **Agree on data timing, validation split and training target** (`docs/data-and-ml.md`).
6. **Review architecture and interface boundaries** (`docs/architecture.md`).
7. **Mark P0 review sign-off and unresolved items** (`docs/P0_CHECKLIST.md`).
8. Only after that, begin P1 app/backend setup and local connectivity.

## 6. Planned demonstration path

Open app → search AAPL → historical chart (last completed session) → AI direction + probability → optional sentiment/SHAP → portfolio creation → analyze and optimize → prediction history → compare older predictions with actual results → show versioned model monitoring and a **simulated/controlled** promotion test.

Use sample/offline data when public financial data or news is unavailable. Label simulated results plainly.
