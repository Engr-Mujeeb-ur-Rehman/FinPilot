# System Architecture — P0 Design

## Overview

Single Android-focused Expo app and a single LAN-hosted FastAPI server; external data is collected by backend only. SQLite and model files live on laptop. CPU-capable baseline ML is prioritized. FinBERT and FAISS are optional add-on services, not mandatory dependencies for the MVP.

```mermaid
flowchart TB
  subgraph PHONE[Android phone / Expo app]
    NAV[Navigation & typed screens]
    CLIENT[API client, state, caching]
    NAV --> CLIENT
  end
  subgraph LAPTOP[Laptop / FastAPI]
    ROUTES[Versioned API routes / validation]
    STOCK[Market data & technical indicators]
    MODEL[Active ML model & explanations]
    SENT[Optional FinBERT news sentiment]
    PORT[Portfolio risk & SciPy optimizer]
    DB[(SQLite)]
    VEC[(Optional FAISS)]
    ART[(Versioned model artifacts)]
    CLIENT <--> ROUTES
    ROUTES --> STOCK
    ROUTES --> MODEL
    ROUTES --> SENT
    ROUTES --> PORT
    ROUTES <--> DB
    MODEL --> ART
    MODEL --> VEC
    ROUTES --> MODEL
  end
  PROVIDER[yfinance / permitted news or offline fixtures] --> STOCK
  PROVIDER --> SENT
  classDef mobile fill:#DBEAFE,stroke:#2563EB,color:#1E3A8A;
  classDef ml fill:#EDE9FE,stroke:#7C3AED,color:#3B0764;
  classDef portfolio fill:#FFEDD5,stroke:#EA580C,color:#7C2D12;
  classDef store fill:#DCFCE7,stroke:#16A34A,color:#14532D;
  class NAV,CLIENT,ROUTES,STOCK,PROVIDER mobile;
  class MODEL,SENT,ART ml;
  class PORT portfolio;
  class DB,VEC store;
```

## Responsibility boundaries

| Layer | Responsibility | Does NOT do |
|---|---|---|
| React Native app | input, navigation, rendering, local UI state, typed API calls | train or execute heavy Python models |
| FastAPI routes | validate input, authenticate if ever public, translate to services | contain model math directly |
| Market service | fetch, cache, normalize completed OHLCV bars | promise exchange-grade live data |
| Features service | reproducible technical indicators and feature schemas | use next-day labels at inference |
| Inference service | load approved artifact, return versioned score, optional SHAP | rewrite model during a request |
| Sentiment service | run dated headline inference/cache or return unavailable | mix future news into historical rows |
| Portfolio service | volatility, covariance, concentration and optimization | place trades |
| SQLite layer | reliable structured data and prediction outcomes | store plaintext secrets or private brokerage credentials |
| FAISS (P2) | return *historical* near-neighbor experiences | update predictive model weights |
| Training jobs | offline training, evaluation, candidate promotion | execute automatically on a normal prediction request |

## API design choice

Use `GET` for read-only market/portfolio/history requests; **`POST /api/v1/predictions` records a new prediction**. A read-only stock-analysis `GET` should not unexpectedly write a prediction record. See `api-contracts.md`.

## Security/network

- Phone uses laptop's LAN IPv4 address, not `127.0.0.1`.
- Development server binds to appropriate LAN interface during testing; firewall restricts access to local private network.
- Protect public deployments separately: HTTPS, authentication/authorization, request throttling, transport security and migration away from locally shared demo data.
- No user passwords or brokerage access in MVP.

## Model history

Prediction record stores immutable feature snapshot, as-of completed session, target session, model ID and score. An outcome record is attached **later**, after closing data is settled. Version promotion is an offline process; `active_model` pointer changes only when acceptance metrics pass.

## Component dependency order

UI mock/screens and API schema may be designed in parallel; backend feature engineering precedes model inference; baseline model precedes combined sentiment model; portfolio risk precedes optimization; recording predictions precedes outcome evaluation; outcome evaluation precedes adaptive retraining.
