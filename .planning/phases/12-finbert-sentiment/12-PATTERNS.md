# Phase 12: FinBERT Sentiment - Pattern Map

**Mapped:** 2026-12-04
**Files analyzed:** 11
**Analogs found:** 9 / 11

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `backend/app/services/sentiment.py` | service/classifier | batch transform + provider I/O | `backend/app/services/market_data.py` | role-match |
| `backend/app/services/news_provider.py` | provider/adapter | external request + transform | `backend/app/services/market_data.py` | role-match |
| `backend/app/schemas/models.py` | schema/model | request-response | existing nested blocks in this file | exact |
| `backend/app/api/routes.py` | controller/route | request-response | `_compute_stock_analysis` in this file | exact |
| `backend/tests/test_sentiment.py` | test | unit/API transform | `backend/tests/test_p1_mvp.py` | role-match |
| `backend/tests/test_p1_mvp.py` | test | API integration | existing file | exact |
| `mobile/src/types/finpilot.ts` | type contract | transform | existing `NewsHeadline` / `SentimentSummary` | exact |
| `mobile/src/services/api.ts` | API client | request-response | `fetchStockAnalysis` in this file | exact |
| `mobile/src/screens/StockDetailScreen.tsx` | component | presentation | sentiment card in this file | exact |
| `docs/api-contracts.md` | contract/config | request-response | existing analysis contract section | exact |
| `backend/requirements.txt` | config/dependency | config | existing file | exact |

## Pattern Assignments

### `backend/app/services/sentiment.py` (service/classifier, batch transform + external I/O)

**Analog:** `backend/app/services/market_data.py`

**Cache and process-local state pattern** (lines 12-35):
```python
from datetime import datetime, timezone
import threading
import time

SUPPORTED_TICKER = re.compile(r"^[A-Z]{1,5}$")
CACHE_TTL_SECONDS = 300.0  # 5-minute in-memory quote/history cache

_history_cache: dict[tuple[str, str], tuple[float, pd.DataFrame, str]] = {}
_cache_lock = threading.Lock()


def clear_market_cache() -> None:
    with _cache_lock:
        _history_cache.clear()
```

For sentiment, copy the process-local TTL/cache structure and lock discipline, but do not persist provider headline text unless the selected source permits it. Key source and inference cache entries separately; never cache a fabricated `available: true` result.

**Provider failure and stale fallback pattern** (lines 57-113):
```python
cache_key = (symbol, period)
now_mono = time.monotonic()
if use_cache:
    with _cache_lock:
        cached = _history_cache.get(cache_key)
        if cached and (now_mono - cached[0]) < CACHE_TTL_SECONDS:
            return MarketHistoryResult(...)

try:
    raw = yf.Ticker(symbol).history(...)
except Exception as exc:
    with _cache_lock:
        stale = _history_cache.get(cache_key)
    if stale is not None:
        return MarketHistoryResult(..., data_status="cached", ...)
    raise api_error(503, "MARKET_DATA_UNAVAILABLE", "Market data is currently unavailable.") from exc
```

Sentiment must be more restrictive: provider/model failure should return an explicit unavailable object, not fail the stock-analysis request. Copy the cache and exception isolation shape, while keeping the API fallback local to `_compute_stock_analysis`.

**Normalization pattern** (lines 36-55):
```python
def normalize_ohlcv_frame(raw: pd.DataFrame) -> pd.DataFrame:
    df = raw.copy()
    df = df[list(REQUIRED_OHLCV_COLUMNS)].dropna(subset=["Open", "High", "Low", "Close"])
    df["Volume"] = df["Volume"].fillna(0).clip(lower=0)
    df = df[df["Close"] > 0]
    df = df.sort_index()
    df = filter_completed_bars(df)
    df = df[~df.index.duplicated(keep="last")]
    return df
```

Apply this same defensive approach to headline normalization: reject blanks/invalid timestamps, UTC-normalize timestamps, deduplicate stable IDs/text, and bound the batch.

**No analog found for model-specific code:** the repository has no FinBERT loader or classifier service. Use injected provider/classifier seams and lazy optional loading; do not import or download the model at module import time.

---

### `backend/app/services/news_provider.py` (provider/adapter, external request-response)

**Closest analog:** `backend/app/services/market_data.py`

**Result dataclass and normalized metadata pattern** (lines 1-23):
```python
@dataclass
class MarketHistoryResult:
    ticker: str
    frame: pd.DataFrame
    source: str
    data_status: str
    retrieved_at: str
```

Define a provider-neutral headline record/result dataclass in the selected split. Preserve `provider_id`, `title`, `source`, `url`, `ticker`, timezone-aware `published_at`, and provider/retrieval status.

**Provider call and unavailable result pattern** (lines 62-105):
```python
try:
    raw = yf.Ticker(symbol).history(...)
except Exception as exc:
    stale = ...
    if stale is not None:
        ...
    raise api_error(503, "MARKET_DATA_UNAVAILABLE", "Market data is currently unavailable.") from exc
```

Do not expose raw provider exceptions. The provider choice and timeout remain unresolved; add no assumptions about a paid service or historical coverage.

**No analog found for provider selection:** yfinance `get_news` is only a candidate source, while a permitted provider or approved manual fixture is not yet selected.

---

### `backend/app/schemas/models.py` (Pydantic schema, response)

**Analog:** existing response block in this file

**Existing optional nested fields pattern** (lines 108-130):
```python
class TechnicalBlock(BaseModel):
    sma_10: float | None = None
    sma_20: float | None = None
    ...


class StockAnalysisResponse(BaseModel):
    ticker: str
    ...
    prediction: PredictionBlock
    technical: TechnicalBlock
    sentiment: dict | None = None
    explanation: dict | None = None
    retrieved_at: str
```

Replace only the temporary `sentiment: dict | None` with explicit Pydantic classes for the finalized contract. Mirror the proposed nested shape in research, but do not freeze unresolved field names/aggregation in this mapping artifact.

**Literal and range validation pattern** (lines 70-113):
```python
class PredictionBlock(BaseModel):
    direction: Literal["UP", "DOWN"]
    probability_up: float = Field(ge=0.0, le=1.0)
    confidence_tier: Literal["low", "moderate", "high"]
```

Use `Literal` for Bullish/Neutral/Bearish and `Field(ge=0.0, le=1.0)` for class probabilities; keep any signed aggregate bounded with `Field(ge=-1.0, le=1.0)` once the contract is approved.

---

### `backend/app/api/routes.py` (controller/route, request-response)

**Analog:** `_compute_stock_analysis` and route handlers in this file

**Core integration pattern** (lines 72-129):
```python
def _compute_stock_analysis(
    ticker: str, as_of_session: str | None = None
) -> tuple[StockAnalysisResponse, dict[str, float], int]:
    symbol = validate_ticker(ticker)
    history_res = get_stock_history(symbol, period="6mo")
    resolved_session, last_row, feature_snapshot = extract_feature_row(
        history_res.frame, as_of_session=as_of_session
    )
    score = predict_direction(feature_snapshot)
    target_sess = next_trading_session(resolved_session)
    response = StockAnalysisResponse(
        ticker=symbol,
        as_of_session=resolved_session,
        target_session=target_sess,
        prediction=PredictionBlock(...),
        technical=TechnicalBlock(...),
        sentiment=None,
        explanation=None,
    )
```

Attach sentiment after resolved `as_of_session` is known. Provider/model failures must catch locally and set `sentiment` to the explicit unavailable shape, preserving the technical/prediction response. The route and `POST /predictions` share `_compute_stock_analysis`, so integration here naturally also keeps save-preview behavior consistent.

**Read-only route pattern** (lines 162-166):
```python
@router.get("/stocks/{ticker}/analysis", response_model=StockAnalysisResponse)
def stock_analysis(ticker: str) -> StockAnalysisResponse:
    """Read-only ML & technical analysis preview (never writes to DB — T-07)."""
    analysis, _, _ = _compute_stock_analysis(ticker)
    return analysis
```

Keep analysis read-only and do not add auth or a second sentiment endpoint unless separately required.

---

### `mobile/src/types/finpilot.ts` (type contract)

**Analog:** existing sentiment types

**Existing contract** (lines 99-115):
```typescript
export interface NewsHeadline {
  id: string;
  title: string;
  source: string;
  published_at: string;
  sentiment: 'Bullish' | 'Neutral' | 'Bearish';
}

export interface SentimentSummary {
  available: boolean;
  label?: 'Bullish' | 'Neutral' | 'Bearish';
  score?: number; // -1 to +1
  model?: string;
  headlines: NewsHeadline[];
}
```

This is the nearest mobile type to extend. Add only provider-backed optional fields once they are approved; retain `headlines: []` for unavailable state and do not make local mock inference look like live FinBERT.

---

### `mobile/src/services/api.ts` (API client, request-response)

**Analog:** `fetchStockAnalysis`

**Null-tolerant response mapping** (lines 395-471):
```typescript
const raw = await fetchJson<{ ... sentiment: null | {
  available?: boolean;
  label?: 'Bullish' | 'Neutral' | 'Bearish';
  score?: number;
  model?: string;
  headlines?: StockAnalysis['sentiment']['headlines'];
}; }>(...)

sentiment: {
  available: Boolean(raw.sentiment?.available),
  label: raw.sentiment?.label,
  score: raw.sentiment?.score,
  model: raw.sentiment?.model,
  headlines: raw.sentiment?.headlines ?? [],
},
```

Preserve this pattern: `available` is the gate, optional fields may be absent, and a `null` or unavailable response maps to an empty safe UI state.

---

### `mobile/src/screens/StockDetailScreen.tsx` (component, presentation)

**Analog:** existing Market News & Sentiment card

**Unavailable and available rendering** (lines 868-952):
```tsx
{analysis.sentiment.available && analysis.sentiment.label ? (
  <Badge
    variant={...}
    label={`${analysis.sentiment.label} (${...})`}
  />
) : (
  <Badge variant="neutral" icon="file-text" label="Baseline Only" />
)}

{!analysis.sentiment.available ? (
  <View style={styles.noNewsBox}>
    <Text>No dated headlines available for this session — technical baseline only.</Text>
  </View>
) : (
  <View style={styles.headlinesList}>
    {analysis.sentiment.headlines.map((headline) => (
      <View key={headline.id}>
        <Text>{headline.title}</Text>
        <Text>{headline.source} · {headline.published_at}</Text>
        <Badge label={headline.sentiment} />
      </View>
    ))}
  </View>
)}
```

Copy this card structure and retain plain-text rendering. Add URL/probability details only as optional fields after contract approval; do not render provider/model errors as fabricated sentiment.

---

### `mobile/src/data/sampleData.ts` (local sample fallback; not a model implementation)

**Analog:** existing fallback generator

**Current mock sentiment pattern** (lines 355-414):
```typescript
const headlines = SAMPLE_HEADLINES[upper] ?? [];
const hasNews = headlines.length > 0;
let sentimentLabel: 'Bullish' | 'Neutral' | 'Bearish' = 'Neutral';
let sentimentScore = 0.04;
if (hasNews) {
  // demo label/count calculation
}

sentiment: hasNews
  ? {
      available: true,
      label: sentimentLabel,
      score: sentimentScore,
      model: 'FinBERT (session headlines)',
      headlines,
    }
  : { available: false, headlines: [] }
```

Keep sample/fallback status distinct. Do not change this block to imply real inference; remote provider-backed data must remain separate from `buildStockAnalysisFromBars`.

---

### `backend/tests/test_p1_mvp.py` (test, API integration)

**Analog:** existing fixture and optional-field test

**Fixture monkeypatch pattern** (lines 61-88):
```python
@pytest.fixture()
def stub_market_data(monkeypatch):
    clear_market_cache()

    def _fake_history(...):
        return MarketHistoryResult(...)

    monkeypatch.setattr("app.services.market_data.get_stock_history", _fake_history)
    monkeypatch.setattr("app.api.routes.get_stock_history", _fake_history)
```

Use `monkeypatch` for both fake provider and fake classifier in Phase 12 tests. Patch at the service boundary, not the network/client library.

**Existing honest-unavailable invariant** (lines 148-160):
```python
# T-16: optional P2 fields are explicitly null rather than fabricated
assert body["sentiment"] is None
assert body["explanation"] is None
```

Update this assertion for the Phase 12 explicit unavailable representation while retaining the invariants that core stock analysis succeeds and `GET` creates no saved predictions.

---

### `backend/tests/test_sentiment.py` (test, unit/API)

**Analog:** `backend/tests/test_p1_mvp.py`

Use the existing FastAPI `TestClient`, synthetic OHLCV fixture, and monkeypatch style. Add deterministic fake-provider/fake-classifier tests for:
- positive, negative, and neutral labels,
- probability range and sum,
- pre-cutoff inclusion and equal/after-cutoff exclusion,
- timezone normalization,
- unavailable provider/model/no-valid-headline fallback,
- core analysis success while sentiment is unavailable.

No ordinary test should download Hub artifacts or call live news APIs.

---

### `backend/requirements.txt` (dependency config)

**Existing pinned/tested stack** (lines 1-12):
```text
fastapi
uvicorn[standard]
pydantic
yfinance
pandas
numpy
scipy
scikit-learn
xgboost
joblib
PyJWT>=2.8
httpx
pytest
```

Do not add `torch` or `transformers` automatically. Research marks both as SUS and requires a human verification checkpoint; model license also remains unresolved.

---

### `docs/api-contracts.md` (API contract)

**Shared contract convention** (lines 8-14):
```markdown
- All timestamps: ISO 8601 with timezone for instants
- Optional sentiment/SHAP is `null` or `available: false` instead of made-up values.
- API changes require updating this document, TypeScript interfaces and both reviewers' approval.
```

**Existing analysis example** (lines 103-128):
```json
"sentiment": null,
"explanation": null,
"retrieved_at": "2026-10-19T10:00:00Z"
```

Update the contract together with Pydantic and TypeScript only after provider, license, cutoff, and nested-field decisions are resolved. Keep `null` or `available: false` as valid unavailable representations.

## Shared Patterns

### Optional Advanced-AI fallback
**Source:** `backend/app/api/routes.py:91-127`, `backend/app/schemas/models.py:116-130`
**Apply to:** route integration and Pydantic/mobile response contracts
```python
sentiment=None,
explanation=None,
retrieved_at=history_res.retrieved_at,
```
Preserve core stock analysis even when optional provider or model capability is unavailable.

### Cache / process-local state
**Source:** `backend/app/services/market_data.py:22-35`
**Apply to:** sentiment source and model caches
```python
_history_cache: dict[tuple[str, str], tuple[float, pd.DataFrame, str]] = {}
_cache_lock = threading.Lock()
```
Use bounded TTL caches and locks; model state may be a process singleton. Any proposed cache TTL remains unconfirmed.

### Monotonic cutoffs and UTC timestamps
**Source:** `backend/app/services/feature_engineering.py` and `market_data.py`
**Apply to:** headline filtering and serialization
```python
resolved_session, last_row, feature_snapshot = extract_feature_row(...)
retrieved_at = datetime.now(timezone.utc).isoformat()
```
Use the resolved analysis session as the point-in-time cutoff, normalize headline instants to UTC ISO-8601, and never infer a cutoff from the mobile request time.

### API error isolation
**Source:** `backend/app/api/deps.py:17-20`, `backend/app/services/market_data.py:88-105`
**Apply to:** provider/model failures
```python
raise api_error(503, "MARKET_DATA_UNAVAILABLE", "Market data is currently unavailable.") from exc
```
Return a controlled unavailable state for sentiment rather than raw exceptions or a failed core analysis. HTTP 503 is appropriate if a dedicated upstream endpoint exists; do not downgrade the existing stock-analysis response unless separately specified.

### Deterministic test seams
**Source:** `backend/tests/test_p1_mvp.py:61-88`
**Apply to:** provider/classifier/model tests
```python
monkeypatch.setattr("app.services.market_data.get_stock_history", _fake_history)
monkeypatch.setattr("app.api.routes.get_stock_history", _fake_history)
```
Inject fake provider and classifier objects/functions for ordinary tests. Keep mobile typecheck and UI assertions separate from model/network execution.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `backend/app/services/sentiment.py` | FinBERT inference service | batch transform | No existing ML inference service pattern; add optional lazy classifier within service boundaries. |
| `backend/app/services/news_provider.py` | news provider adapter | external request | No existing provider-neutral news adapter; provider remains unresolved. |
| `backend/tests/test_sentiment.py` | sentiment test suite | unit/API | No existing FinBERT/headline tests; add deterministic fake-provider/classifier coverage. |

## Metadata

**Analog search scope:** `.planning/STATE.md`, Phase 12 roadmap/research, `backend/app/{api,schemas,services}`, `backend/tests`, `mobile/src/{types,services,screens,data}`, `docs/api-contracts.md`, backend/mobile dependency manifests.
**Files scanned:** 18 tracked/phase files; 11 implementation/contract files classified.
**Pattern extraction date:** 2026-12-04
