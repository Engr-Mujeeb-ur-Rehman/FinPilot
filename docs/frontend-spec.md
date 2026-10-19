# Frontend Design Specification — React Native / Expo / TypeScript

**P0 design** — The screens below will initially render **mock data**, then use typed FastAPI responses once P1 integration is ready. Android-first; portrait 360–430 logical px layouts must not overflow. No paid UI libraries required.

## 1. Design system

| Token | Proposed value | Use |
|---|---|---|
| Primary navy | `#14243A` | app header, titles, navigation |
| Accent teal | `#0F9D92` | buttons, selected tab, neutral highlights |
| Blue | `#2563EB` | stock/data summary |
| Purple | `#7C3AED` | AI prediction / explanations |
| Amber | `#D97706` | portfolio risk / warnings |
| Green | `#15803D` | positive result with visible text label |
| Red | `#B91C1C` | negative result and errors |
| Background | `#F6F8FC` | page background |
| Surface | `#FFFFFF` | raised content cards |
| Secondary text | `#64748B` | metadata, timestamps |

- **Typography:** 26–30sp dashboard page title, 20–22sp screen title, 16–18sp card heading, 14–16sp body, 12–13sp captions.
- **Spacing:** 8px grid; 16px horizontal page margin; 12–16px between cards; 12–16px inside cards.
- **Cards:** 12–16px corner radius, light border/subtle shadow, high contrast; do not rely on color alone for BUY/SELL/UP/DOWN/risk.
- **Buttons:** >=44 logical px target height, disabled/loading states, visible feedback.
- **Charts:** dates + units + accessible summaries; display source and **data as-of** timestamp.
- **Risk/safety:** recurring 'Educational information, not investment advice' text, no automated trading CTA.

## 2. Navigation map

```mermaid
flowchart TD
  Launch[Launch] --> Onboarding[Onboarding: first use]
  Launch --> Tabs[Tab shell]
  Onboarding --> Tabs
  Tabs --> Home[Home]
  Tabs --> Markets[Markets]
  Tabs --> Portfolio[Portfolio]
  Tabs --> Insights[Insights]
  Tabs --> Profile[Profile]
  Home --> Stock[Stock details]
  Markets --> Stock
  Portfolio --> Add[Add/Edit Holding]
  Portfolio --> Compare[Optimization comparison]
  Insights --> PredDetail[Prediction record]
  classDef mobile fill:#DBEAFE,stroke:#2563EB,color:#172554;
  classDef detail fill:#EDE9FE,stroke:#7C3AED,color:#3B0764;
  class Launch,Onboarding,Tabs,Home,Markets,Portfolio,Insights,Profile mobile;
  class Stock,Add,Compare,PredDetail detail;
```

**Suggested Expo Router paths** (finalize in P1):

```text
mobile/app/_layout.tsx
mobile/app/index.tsx               # launch redirect
mobile/app/onboarding.tsx
mobile/app/(tabs)/_layout.tsx
mobile/app/(tabs)/home.tsx
mobile/app/(tabs)/markets.tsx
mobile/app/(tabs)/portfolio.tsx
mobile/app/(tabs)/insights.tsx
mobile/app/(tabs)/profile.tsx
mobile/app/stocks/[ticker].tsx
mobile/app/portfolio/holding.tsx
mobile/app/portfolio/compare.tsx
mobile/app/predictions/[id].tsx
```

## 3. Screen-by-screen wireframes and behavior

### 3.1 Splash / Launch — Developer A

```text
┌─────────────────────────────┐
│                             │
│          ◉ FinPilot         │
│    Predict • Understand     │
│       • Manage risk         │
│                             │
│       Checking setup…       │
└─────────────────────────────┘
```

- First launch routes to onboarding; returning user to tabs.
- Avoid a fake forced delay. Show setup retry when local preferences unavailable.

### 3.2 Onboarding — Developer A

3 short cards: (1) market & news indicators, (2) risk-aware portfolio insights, (3) prediction learning and limitations. User selects conservative/moderate/aggressive and sees disclaimer. `Get Started` saves preference locally and eventually via `/preferences`.

### 3.3 Home — Developer A

```text
┌─────────────────────────────┐
│ FINPILOT        Hello there  │
│ [ Search ticker...         ] │
├─────────────────────────────┤
│ [ Market data as-of: date ] │
│ Overview: Watchlist         │
│ [AAPL] [MSFT] [NVDA]        │
├─────────────────────────────┤
│ Portfolio snapshot          │
│ [Value] [Risk]              │
├─────────────────────────────┤
│ Latest saved predictions    │
│ [UP 60%] [DOWN 55%]         │
└────Home Markets ...─────────┘
```

- Stock search opens Stock Details; portfolio snapshot opens Portfolio.
- Do not invent 'market live' ticker prices; show last completed available price and timestamp.
- No watchlist persistence in early MVP unless added to schema deliberately; show sample watchlist clearly labeled.

### 3.4 Markets — Developer B

- Full-width symbol search input; recent tickers, available ticker list/fixture, query result cards.
- Each card: symbol, company display name when available, last price and time, simple change with period labeling.
- Search validation: uppercase/trim symbol, empty query guard, unsupported ticker message, cancel/retry.
- Selecting card opens `stocks/[ticker]`.

### 3.5 Stock Details — Developer A

```text
┌─────────────────────────────┐
│ < AAPL    Apple Inc.         │
│ Last completed close   $--- │
│ As of: YYYY-MM-DD          │
├─────────────────────────────┤
│ [1M] [3M] [6M] [1Y]        │
│ [        line chart       ] │
├─────────────────────────────┤
│ AI DIRECTION                │
│ UP / DOWN     Model score --│
│ Model: xgb_v1   target: --- │
├─────────────────────────────┤
│ Technical signals           │
│ [RSI] [MACD] [Volatility]   │
├─────────────────────────────┤
│ News sentiment              │
│ Positive / Negative / N/A   │
├─────────────────────────────┤
│ Why this prediction?        │
│ Top SHAP factors / N/A      │
│ [Save prediction]           │
└─────────────────────────────┘
```

- `Save prediction` calls `POST /predictions`; viewing analysis alone should not produce duplicate prediction logs.
- Clearly distinguish **model score** from a statistically calibrated probability. Show unavailable sentiment/SHAP blocks when P2 features are missing.
- On every card show source, updated time and explanation of data caveats.

### 3.6 Portfolio — Developer B

```text
┌─────────────────────────────┐
│ Portfolio            [+ Add]│
│ Estimated current value     │
│ Based on delayed closes     │
├─────────────────────────────┤
│ Holdings                    │
│ [AAPL]  qty --   share --%  │
│ [MSFT]  qty --   share --%  │
├─────────────────────────────┤
│ Allocation donut chart      │
│ Risk: ___ Volatility: ____  │
│ Concentration warning?      │
│ [Analyze]    [Optimize]     │
└─────────────────────────────┘
```

- Add/Edit Holding: ticker, positive quantity, nonnegative average cost, save/cancel and confirmation.
- Warn if insufficient history/aligned dates; user should see no misleading risk chart.
- Distinguish estimated prices and weighted allocation from invested cost.

### 3.7 Optimization Comparison — Developer B (with A contributing charts)

- Side-by-side/stacked current vs suggested allocation charts.
- Risk metrics with units and frequency (e.g. annualized volatility estimate).
- Explain constraints (long-only, 100% allocated, optional per-symbol cap), algorithm, history window; no buy-trade button.
- If solver fails/infeasible, show reason and keep original portfolio unchanged.

### 3.8 Insights — Developer B

- Summary cards: evaluated predictions, accuracy/F1 *when enough cases exist*, active model version, last outcome update.
- Filterable prediction history with timestamp, target session, correct/incorrect/pending.
- Model version comparison table (P3), optional similar historical cases (P2).
- Never show fictional improvement percentages; empty state: 'No completed outcomes yet'.

### 3.9 Profile/Settings — Developer B

- Risk preference selector and investment horizon field (optional); change confirmation.
- Data provider disclaimer, demo-data reset, backend connectivity diagnostic, app/about.
- **No account creation or login** during LAN-only student MVP.

## 4. Shared components — jointly reviewed

| Component | Initial owner | API contract |
|---|---|---|
| `StockCard` / `PriceChart` | A | Stock summary/history |
| `PredictionCard` / `FactorRow` | A | Prediction result |
| `RiskBadge` / `PortfolioAllocationChart` | B | Portfolio analysis |
| `HoldingRow` / `AddHoldingForm` | B | Holding input/output |
| `MetricCard` / `TimestampNotice` | A | universal |
| `LoadingState` / `ErrorState` / `EmptyState` | B | universal |
| `AppHeader`, `PrimaryButton`, `AppCard` | Joint | universal |

## 5. Interaction states

All remote-data components use one of:
- **idle:** no request yet;
- **loading:** indicator and disabled duplicate submission;
- **success:** valid data and source timestamp;
- **empty:** no rows / no holdings / no resolved predictions;
- **stale:** cached response with visible date;
- **error:** concise cause and retry action;
- **unavailable:** optional sentiment/SHAP not installed or no permissible dataset.

## 6. Frontend data/client rules

- Central typed HTTP client: `mobile/services/api.ts`; base URL through Expo public environment config for LAN testing; never embed secrets in `EXPO_PUBLIC_...` variables.
- Use one shared JSON response contract from `api-contracts.md`; data parsing handles null/optional fields.
- Reusable feature data models in `mobile/types/`; forms validate before request; backend validates again.
- On API offline, app should still navigate but not invent latest predictions.

## 7. Phase split and UI acceptance

**Developer A screens:** Splash, Onboarding, Home, Stock Details.  
**Developer B screens:** Markets, Portfolio, Insights, Profile; optimization comparison.  
**Joint:** shared theme/components, all routes, accessibility and end-to-end navigation.

P1.2 is complete when both halves are merged, all screens load from mock data, input forms work, navigation works, and empty/loading/error screens can be demonstrated. **Only then connect full backend responses.**
