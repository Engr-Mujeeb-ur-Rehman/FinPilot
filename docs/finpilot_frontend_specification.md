# FinPilot — Frontend Specification (`docs/frontend-spec.md`)

**System:** FinPilot — Adaptive AI-Based Financial Decision Support and Portfolio Risk Optimization System  
**Version:** 0.1 (P0/P1 Draft)  
**Platform:** Android-first via Expo Go / React Native (`NFR-02`)  
**Related Documents:** `SRS.md`, `docs/api-contracts.md`, `docs/P0_CHECKLIST.md`

---

## 1. Design Philosophy & Visual Principles

FinPilot is an educational decision-support and risk-analysis application, not a high-frequency trading terminal. The interface is designed to feel calm, institutional, and transparent.

- **Non-AI Cliché Aesthetic:** Avoid neon gradients, glassmorphism, glowing orbs, sparkle icons (`✨`), and chatbot layouts. Present all model outputs using structured financial cards, gauges, tables, and charts.
- **Honest Uncertainty (`NFR-11`, `FR-23`):** Never present predictions as guaranteed advice. Label next-session probabilities explicitly as **uncalibrated model scores** until calibration is verified. Always display data timestamps (`as_of`), model versions, and an educational disclaimer.
- **Accessible by Default (`NFR-10`):**
  - Minimum interactive touch target: **`44x44px`** across all buttons, tabs, chips, and list rows.
  - Never rely on color alone for status or risk cues; always pair color with an icon and text label (e.g., `▲ Bullish`, `▼ Bearish`, `⚠ High Concentration`).
  - Maintain WCAG AA contrast ratios in both Light and Dark modes.
- **Tabular Precision:** Apply `fontVariant: ['tabular-nums']` to all prices, percentages, probabilities, volatility figures, and dates so numerical columns align cleanly.

---

## 2. Dual-Theme System (Light, Dark & System Default)

The app supports three appearance modes—**System**, **Light**, and **Dark**—configured via `app.json` (`"userInterfaceStyle": "automatic"`) and managed through a centralized `ThemeContext` (`src/theme/ThemeContext.tsx`) persisted locally.

### 2.1 Color Tokens (`src/theme/tokens.ts`)

| Token | Light Mode ("Warm Editorial") | Dark Mode ("Graphite & Sage") | Usage |
|---|---|---|---|
| `background` | `#FAF8F5` | `#09090B` | Main screen canvas |
| `surface` | `#FFFFFF` | `#141417` | Card surfaces & sheets |
| `surfaceSubtle` | `#F1EFEA` | `#1E1E22` | Text inputs, segmented control tracks |
| `border` | `#E8E4DE` | `#27272A` | Crisp 1px borders and dividers |
| `textPrimary` | `#18181B` | `#F4F4F5` | Headings, prices, primary copy |
| `textSecondary` | `#52525B` | `#D4D4D8` | Subtitles, secondary labels |
| `textMuted` | `#71717A` | `#A1A1AA` | Timestamps, model versions, disclaimers |
| `accent` | `#14532D` | `#34D399` | Primary buttons, active tab tint |
| `accentSoft` | `#DCFCE7` | `#064E3B` | Active pill/chip fills |
| `onAccent` | `#FFFFFF` | `#09090B` | Text/icons placed on `accent` fills |
| `riskLowText` / `Fill` | `#15803D` / `#DCFCE7` | `#4ADE80` / `#052E16` | Low risk, UP signal, positive SHAP |
| `riskModText` / `Fill` | `#B45309` / `#FEF3C7` | `#FBBF24` / `#451A03` | Moderate risk, stale data, offline banner |
| `riskHighText` / `Fill` | `#B91C1C` / `#FEE2E2` | `#F87171` / `#450A0A` | High risk, DOWN signal, negative SHAP, errors |

> **Neutrality Rule:** At least 85% of every screen must remain neutral (`background`, `surface`, `textPrimary`, `textMuted`). Semantic green/amber/red tokens are reserved strictly for risk levels, directional signals, and system alerts.

### 2.2 Typography & Layout Scale
- **Font Family:** `Inter` (loaded via `expo-font`, fallback to system sans-serif).
- **Type Scale:**
  - `screenTitle`: `22px`, Bold (`700`)
  - `heroMetric`: `28px`, Bold (`700`), `tabular-nums`
  - `sectionHeader`: `16px`, SemiBold (`600`)
  - `body`: `14px`, Regular (`400`), `lineHeight: 20`
  - `metadata`: `12px`, Regular (`400`)
- **Spacing & Radii:**
  - Screen horizontal padding: `16px`
  - Card internal padding: `16px`, vertical gap between cards: `12px`
  - Card radius: `12px` | Button & Input radius: `10px` | Pill/Badge radius: `999px`

---

## 3. Navigation Architecture (`FR-01`)

Bottom Tab Navigator (5 primary tabs) + 2 nested stack routes:

```text
Root (ThemeProvider + NavigationContainer)
└── BottomTabs
    ├── HomeTab        -> HomeScreen
    ├── MarketsTab     -> MarketsScreen
    │                     └── [Nested] StockDetailScreen (params: { ticker })
    ├── PortfolioTab   -> PortfolioScreen
    │                     └── [Nested] AddHoldingScreen (params: { holdingId? })
    ├── InsightsTab    -> InsightsScreen
    └── ProfileTab     -> ProfileScreen
```

- **Tab Bar Styling:** `surface` background, `1px` top `border`, `accent` active tint, `textMuted` inactive tint, outline icons (`lucide-react-native` or `@expo/vector-icons/Feather`), minimum `44px` hit area per tab.
- **Status Bar Sync:** `<StatusBar style={isDark ? 'light' : 'dark'} />`.

---

## 4. Screen Specifications

### 4.1 Home (`HomeScreen`)
- **Purpose:** Quick status overview, portfolio risk summary, and recent saved predictions.
- **Hierarchy & Components:**
  1. **Header Bar:** "FinPilot" title, tappable Risk Profile pill (`Conservative` / `Moderate` / `Aggressive` — `FR-02`), and quick theme toggle icon (`Sun`/`Moon`, `>=44px`).
  2. **Conditional Offline/Sample Banner (`NFR-13`):** Shown when LAN FastAPI backend is unreachable; displays *"Backend offline — viewing sample data"* with a `Retry` action.
  3. **Quick Search Trigger:** Tappable search bar routing to `MarketsTab`.
  4. **Portfolio Risk Snapshot Card:** Holdings count, current annualized volatility, concentration status badge (icon + text), and link to `PortfolioTab`.
  5. **Recent Saved Predictions (`FR-08`):** Compact list of persisted snapshots showing ticker, `as_of` date, uncalibrated UP/DOWN score, and resolution status (`Pending` / `Resolved`).
  6. **Disclaimer Footer (`FR-23`):** Muted educational disclaimer noting delayed/historical data.

### 4.2 Markets (`MarketsScreen`)
- **Purpose:** Ticker search, validation, and watchlist browsing (`FR-03`).
- **Hierarchy & Components:**
  1. **Search Bar:** Ticker input with inline format validation and `>=44px` clear button.
  2. **Watchlist / Available Tickers List:** Card rows displaying Ticker, Company Name, Last Completed Close (`tabular-nums`), delayed quote timestamp (`NFR-12`), and chevron to `StockDetailScreen`.
  3. **Fallback States:** Explicit cards for invalid ticker, empty results, and offline mode.

### 4.3 Stock Detail (`StockDetailScreen` — Nested Route)
- **Purpose:** Single-stock historical analysis, directional model estimate, SHAP drivers, and optional news sentiment (`UC-01`, `FR-04`–`FR-08`, `FR-14`, `FR-16`).
- **Hierarchy & Components:**
  1. **Price Header Card:** Ticker, company name, last completed close, session change badge (icon + text + color), and explicit `Data as of: YYYY-MM-DD (Delayed)` timestamp.
  2. **Historical OHLCV & Indicators Card (`FR-04`, `FR-05`):**
     - Expo Go–compatible chart (`react-native-gifted-charts` + `react-native-svg`) with theme-aware gridlines, unit labels, and date axis.
     - Horizontally scrollable indicator pills (`>=44px` height) toggling at least 3 indicators (e.g., `SMA`, `EMA`, `RSI`, `MACD`).
  3. **Model Signal Card (`FR-07`, `FR-08`, `NFR-11`):**
     - Header: *"Next-Session Direction Estimate"* + model version pill (e.g., `v0.1`).
     - Horizontal probability split bar labeled *"Uncalibrated UP Score: XX%"*.
     - Metadata row: `As-of Session` | `Target Session`.
     - Primary button (`>=44px`): **"Save Prediction Snapshot"** (persists to SQLite with confirmation feedback).
  4. **SHAP Top Drivers Card (`FR-16`, P2 — Collapsible):**
     - Horizontal diverging bar chart showing top positive (`+`, green) and negative (`-`, red) feature contributions tied to the active model version.
  5. **Market News & Sentiment Card (`FR-14`, `FR-15`, P2):**
     - When available: FinBERT sentiment pill (`Bullish` / `Neutral` / `Bearish`), score, and dated headlines with source timestamps.
     - When unavailable: Neutral state reading *"No dated headlines available for this session — technical baseline only."*

### 4.4 Portfolio (`PortfolioScreen`) & Add Holding (`AddHoldingScreen`)
- **Purpose:** Local SQLite portfolio CRUD, risk diagnostics, and constrained long-only optimization (`UC-02`, `FR-09`–`FR-12`).
- **Hierarchy & Components:**
  1. **Portfolio Risk Summary Card (`FR-10`):** Current annualized volatility, concentration warning badge (e.g., `⚠ High Concentration`), and assumptions footnote (history window & frequency).
  2. **Holdings List (`FR-09`):** Rows with Ticker, Quantity / Weight (`tabular-nums`), and `>=44px` Edit/Delete actions.
  3. **Action Row:** `"Add Holding"` (opens `AddHoldingScreen`) and `"Optimize Portfolio"` (`FR-11`).
  4. **Before vs. After Risk Comparison Card (`FR-12`):**
     - Two-column table (`Current` vs. `Suggested`) comparing Volatility, Max Single-Asset Weight, and Concentration.
     - Suggested long-only weight breakdown summing to `100%`.
     - Mandatory caveat footer: *"Suggested weights are based on historical covariance estimates and do not guarantee future risk reduction."*
  5. **Add Holding Form (`AddHoldingScreen`):** Ticker input, Quantity or Target Weight input, inline validation, and full-width `>=44px` Save button.

### 4.5 Insights (`InsightsScreen`)
- **Purpose:** Transparent model evaluation, resolved outcome tracking, version history, and FAISS similarity search (`UC-03`, `UC-04`, `FR-17`–`FR-22`).
- **Hierarchy & Components:**
  1. **Evaluation Metrics Card (`FR-18`):** Accuracy, F1 Score, and Resolved Count—explicitly subtitled *"Computed from resolved outcomes only."*
  2. **Prediction Outcome History (`FR-17`):** List comparing `Predicted Direction & Score` against `Realized Close` with non-color-only badges (`Correct ✓`, `Incorrect ✕`, `Pending ◷`) and `as_of` / `target` dates.
  3. **Model Version & Promotion Log (`FR-20`–`FR-22`, P3):** Active model version, candidate status, and chronological metadata.
  4. **Similar Historical Cases (`FR-19`, P2):** Compact cards displaying nearest-neighbor historical dates and their realized next-session outcomes.

### 4.6 Profile (`ProfileScreen`)
- **Purpose:** User preferences, theme selection, LAN backend configuration, and demo data reset (`FR-02`, `NFR-06`, `NFR-07`, `FR-23`).
- **Hierarchy & Components:**
  1. **Appearance Selector:** 3-segment control (`System` | `Light` | `Dark`, `>=44px` height) updating the entire app immediately.
  2. **Risk Tolerance Selector (`FR-02`):** 3-segment control (`Conservative` | `Moderate` | `Aggressive`) with plain-English descriptions.
  3. **Backend Connection Card (`NFR-02`, `NFR-04`):** Editable LAN FastAPI base URL, live status indicator (`● Connected` / `● Offline`), and `Test Connection` button.
  4. **Demo Data Controls (`NFR-07`):** Outlined danger button (`>=44px`) for **"Reset Demo Data"** with confirmation modal.
  5. **About & Disclaimer Card (`FR-23`, `NFR-12`):** Full educational disclaimer, data provenance (`yfinance` delayed/historical), and app version.

---

## 5. Required UI States (`FR-13`, `NFR-04`, `NFR-13`)

Every data-driven screen must explicitly implement all five states via a shared `StateView` component:

| State | Visual Treatment | User Action |
|---|---|---|
| **Loading** | Neutral animated skeleton blocks matching card geometry (`surfaceSubtle`) | None (non-blocking navigation) |
| **Empty** | Calm outline icon, 1-line explanation (e.g., *"No holdings yet"*) | Primary CTA (e.g., `"Add Holding"`) |
| **Invalid Input** | Inline `riskHighText` message below input field | Edit input |
| **Stale Data** | Muted clock icon + amber badge next to timestamp | Pull-to-refresh or `Refresh` |
| **API Offline** | Amber top banner (*"Backend offline"*) + clearly labeled sample data or offline card | `Retry` button or open `Profile` to check LAN URL |

---

## 6. Reusable UI Primitives (`src/components/ui/`)

To enforce visual consistency and theme compliance, screens should compose from these shared primitives:
- `Card.tsx` — `surface` fill, `1px` `border`, `12px` radius, `16px` padding.
- `Badge.tsx` — Semantic pill supporting `neutral`, `low`, `moderate`, `high` variants with mandatory icon + text props.
- `SectionHeader.tsx` — `sectionHeader` typography with optional right-aligned action or metadata.
- `MetricRow.tsx` — Label + `tabular-nums` value row for tables and comparisons.
- `StateView.tsx` — Unified loading, empty, error, and offline renderer.
- `DisclaimerBanner.tsx` — Compact, theme-aware educational disclaimer (`FR-23`).

---

## 7. Expo Go Compatibility Checklist (`NFR-02`)
- Use `react-native-gifted-charts` + `react-native-svg` for all charts (OHLCV, SHAP, allocation).
- Avoid native charting or UI libraries requiring custom development builds.
- Verify both Light Mode and Dark Mode on a physical Android device via Expo Go, checking chart axis legibility, placeholder text contrast, and `>=44px` tap targets.