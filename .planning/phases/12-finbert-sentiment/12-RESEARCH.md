# Phase 12: FinBERT Sentiment — Research

**Researched:** 2026-12-04  
**Domain:** Dated financial-headline ingestion, local transformer inference, sentiment API/UI  
**Confidence:** MEDIUM — repo boundaries and model semantics are documented; headline availability, licensing, runtime cost, and two package legitimacy gates remain unresolved.

> **Decision supersession (2026-12-05):** This research records a strict-before cutoff as an initial conservative proposal. The owner later approved an inclusive official-close boundary (`published_at <= cutoff`) with no settlement buffer; see `12-DECISIONS.md`. The decision record governs implementation.

## User Constraints

- Scope is Phase 12 only. Do not modify `ROADMAP.md`, `STATE.md`, source code, or configuration; create only this research artifact.
- Do not assume a paid news provider or external credentials. Research implementation options and surface provider decisions.
- Stop after this research artifact; do not create a plan.
- Repo decision D-04: [VERIFIED: `docs/P0_CHECKLIST.md:27`]  
  DATA_8a91c4ef_START
  > Use yfinance/manual demo headlines; store source, URL, publication time; only use news available before prediction.
  DATA_8a91c4ef_END

## Phase Requirements

<phase_requirements>
| ID | Description | Research support |
|---|---|---|
| FR-14 | [VERIFIED: `docs/SRS.md:40`] DATA_19b0d7c2_START “FinBERT classifies available dated financial headlines” DATA_19b0d7c2_END; “score/label and source timestamp shown.” | Normalize source/timestamp first; return per-headline label and class probabilities plus an aggregate and display provenance. |
| FR-15 | [VERIFIED: `docs/SRS.md:41`] DATA_6f20a5b1_START “Historical news features never use future-published headlines” DATA_6f20a5b1_END; “point-in-time alignment test.” | Reject undated items and exclude any item at or after the proposed cutoff as a conservative candidate; the exact cutoff and equality policy remain subject to the blocking owner decision in Task 12-00. |
</phase_requirements>

## Summary

**Primary recommendation:** [ASSUMED] Keep headline collection behind a backend provider adapter and FinBERT inference behind a lazy, process-local service; append an explicitly unavailable-or-available sentiment object to the existing stock analysis response. Treat dated history as unusable unless the provider can prove publication timestamps, ticker association, and rights; when absent, keep the current technical analysis healthy and label the feature unavailable. This follows the repo’s optional-sentiment and point-in-time constraints. [CITED: `docs/data-and-ml.md` §7; `docs/api-contracts.md` §1]

**Scope check:** `.planning/STATE.md` says “P1 Complete (Code & Automated Verification) → Entering P2 (Advanced AI)” and “P2 Advanced AI: Dated FinBERT sentiment (`Phase 12`)”. [VERIFIED: `.planning/STATE.md:3,25-31`] The roadmap calls for headline preparation/cleaning, tokenizer and label extraction, probability extraction, multi-headline aggregation, caching, response integration, and positive/negative/neutral tests. [VERIFIED: `.planning/ROADMAP.md:874-913`]

**Provider risk:** D-04 permits yfinance/manual demo headlines, but the recorded AAPL `get_news(count=10)` check returned `[]`; the yfinance API documents latest-first results and says some locales return an empty list. Historical archive completeness remains unverified. [VERIFIED: `docs/data-feasibility-results.md:16`; CITED: https://ranaroussi.github.io/yfinance/reference/api/yfinance.Ticker.get_news.html; ASSUMED: historical coverage is not yet demonstrated]

## Architectural Responsibility Map

| Capability | Primary tier | Secondary tier | Rationale |
|---|---|---|---|
| News retrieval, validation, normalization, cutoff enforcement | API / Backend | — | Provider and timestamps must be controlled server-side; the repo architecture says external data is collected by backend only. [CITED: `docs/architecture.md` §1] |
| Tokenization, model loading, probabilities, aggregation, cache | API / Backend | — | Model files and Python inference belong on the laptop backend, not the mobile app. [CITED: `docs/architecture.md` §1–2] |
| Sentiment card, headline details, unavailable/sample state | Browser / Client (React Native) | API / Backend | Mobile renders typed API output; backend supplies source timestamps and inference results. [VERIFIED: `mobile/src/screens/StockDetailScreen.tsx:868-948`] |

## Standard Stack

| Component | Recommendation | Provenance / constraint |
|---|---|---|
| Model | `ProsusAI/finbert`, pin a reviewed Hub revision; English finance sentiment with positive/negative/neutral outputs. | Model card documents the three-class output and architecture. Its weights are **CC BY-NC-SA 4.0**, restrict commercial use, and require licensing review for the intended use. [CITED: https://huggingface.co/ProsusAI/finbert] |
| Inference | `transformers` [ASSUMED package recommendation; WARNING: SUS] + `torch` [ASSUMED package recommendation; WARNING: SUS], CPU; load one tokenizer/classifier at process start or first use, reuse it, and keep it optional so analysis can still return without the model. | Official install docs describe Transformers with PyTorch and CPU-only installation; current docs state tested Python 3.11+ / PyTorch 2.6+. [CITED: https://huggingface.co/docs/transformers/installation] |
| Provider | No live provider selected beyond D-04’s yfinance/manual-demo allowance. [ASSUMED] Use a provider interface that accepts D-04-compliant records; yfinance latest-news may be tried as an optional adapter, never assumed complete. Manual records are suitable only for clearly labeled demo fixtures. | D-04 plus empty feasibility observation; no credentials or paid service assumed. [VERIFIED: `docs/P0_CHECKLIST.md:27`; `docs/data-feasibility-results.md:16`] |

**Version/environment check (2026-12-04):** Python 3.11.2, pytest 8.3.5, and yfinance are available in the probed environment; the `torch` and `transformers` modules are not installed, and the `nvidia-smi` command is not present. [VERIFIED: session environment probes] PyPI index queries surfaced versions `transformers 5.26.0` and `torch 2.15.0`; package names/versions remain candidate recommendations, **not approval to install**, because both legitimacy verdicts are SUS. [ASSUMED package recommendations; registry observations from this session; see package gate]

**Model footprint:** Hugging Face’s model tree lists `model.safetensors` at 437,965,908 bytes (~418 MiB), and PyTorch `.bin` at 437,992,753 bytes; repository metadata reports 109,485,059 parameters. [CITED: https://huggingface.co/api/models/ProsusAI/finbert/tree/main?recursive=true&expand=true ; https://huggingface.co/api/models/ProsusAI/finbert] [ASSUMED operational recommendation: download only needed framework weights, keep artifacts out of Git, and budget disk/RAM for model plus PyTorch.]

## Package Legitimacy Audit

The required PyPI legitimacy check returned **SUS** for both recommendations, so planner must add `checkpoint:human-verify` before any install; do not put either package into project dependencies until confirmed. The check reports unknown weekly downloads for each, and a too-new signal for Transformers. [VERIFIED: `gsd-tools query package-legitimacy check --ecosystem pypi transformers torch`, run this session]

| Package | Registry/version observed | Published-at signal | Downloads | Source repo | Verdict / disposition |
|---|---|---|---|---|---|
| `transformers` [ASSUMED package recommendation] | PyPI 5.26.0 observed | 2026-12-04 | Unknown | huggingface/transformers | **SUS** — human verification checkpoint before install |
| `torch` [ASSUMED package recommendation] | PyPI 2.15.0 observed | 2026-10-28 | Unknown | pytorch.org | **SUS** — human verification checkpoint before install |

**Packages removed [SLOP]:** none. **Flagged [SUS]:** `transformers`, `torch` [ASSUMED package recommendations]. This audit is not a license review of the model weights or news source.

## Architecture Patterns

### Recommended data flow

`GET /stocks/{ticker}/analysis` → existing completed-bar analysis and `as_of_session` → provider adapter → normalize/dedupe headlines → strict `published_at < cutoff` filter → tokenize/infer in one bounded batch → per-headline probabilities → aggregate → attach `sentiment`; if provider/model fails or no valid items exist, attach `available: false` and continue returning technical analysis. [VERIFIED: route is `@router.get("/stocks/{ticker}/analysis", response_model=StockAnalysisResponse)` at `backend/app/api/routes.py:162-165`; CITED: `docs/data-and-ml.md` §7; ASSUMED: proposed flow and fallback]

### Headline normalization and point-in-time rule

- Preserve title, source, URL, ticker association, provider ID when present, and timezone-aware publication timestamp; normalize instants to UTC ISO-8601 and reject missing/invalid timestamps for point-in-time use. Source/URL/time and “before prediction” are D-04 requirements; the specific normalization/rejection policy is [ASSUMED]. [VERIFIED: `docs/P0_CHECKLIST.md:27`; CITED: `docs/api-contracts.md` §1]
- Trim whitespace, strip HTML markup, normalize duplicate whitespace, cap text before tokenization, deduplicate deterministically, and reject blank titles or unrelated ticker mappings. These exact normalization/dedup rules are implementation recommendations, not existing repo behavior. [ASSUMED]
- Define cutoff explicitly from the analysis as-of session and exchange timing; do not substitute request time or client time. Apply cutoff before inference and repeat it for historical training datasets. The exact after-close cutoff/settlement buffer should be confirmed before it becomes a locked data rule. [ASSUMED]
- yfinance docs describe “the latest news ... newest first” and note some locales return an empty list. They do not establish historical completeness; treat that capability as unresolved, not impossible. If it omits date/source/url or returns empty, use unavailable state, not synthetic dated data. [CITED: https://ranaroussi.github.io/yfinance/reference/api/yfinance.Ticker.get_news.html; VERIFIED: `docs/data-feasibility-results.md:16`; ASSUMED: historical coverage is not yet demonstrated]

### Model loading and inference

The model card states: [CITED: https://huggingface.co/ProsusAI/finbert]  
DATA_7b13c904_START
> “The model will give softmax outputs for three labels: positive, negative or neutral.”  
> “Labels: 0 positive, 1 negative, 2 neutral”
DATA_7b13c904_END

The official model card’s example uses package name `transformers` [ASSUMED package recommendation; WARNING: SUS], `pipeline("text-classification", model="ProsusAI/finbert")`, and says to pass `top_k=None` to obtain all label scores. [CITED: https://huggingface.co/ProsusAI/finbert]  
DATA_f113d8a4_START
> `from transformers import pipeline`
> `pipeline("text-classification", model="ProsusAI/finbert")`
> `top_k=None`
> `[{'label': 'positive', 'score': 0.898...}]`
DATA_f113d8a4_END

The official model API returned current revision `0bc2ac10dda6929bcb1f77ccc43c7ec5c424f031`; pin a reviewed immutable revision instead of following a moving branch. [CITED: https://huggingface.co/api/models/ProsusAI/finbert]  
DATA_64c6e8aa_START
> `"sha": "0bc2ac10dda6929bcb1f77ccc43c7ec5c424f031"`
DATA_64c6e8aa_END

Use the pipeline with `top_k=None`; map probabilities by returned label strings/config rather than assuming output order. [CITED: https://huggingface.co/ProsusAI/finbert ; https://huggingface.co/docs/transformers/main_classes/pipelines]

```python
# Load once per process; permit an explicit local/cache-only mode for offline runs.
classifier = pipeline(
    "text-classification",
    model="ProsusAI/finbert",
    revision="0bc2ac10dda6929bcb1f77ccc43c7ec5c424f031",
    top_k=None,
    device=-1,  # [ASSUMED] select CPU for the proposed local setup
)
batch_outputs = classifier([item.title for item in valid_headlines])
per_headline = [
    {entry["label"].casefold(): float(entry["score"]) for entry in row}
    for row in batch_outputs
]
```

`top_k=None` returns every class score, while model loading supports cached/local-only operation; pin the actual model revision and exercise local-only behavior after an explicit model download. [CITED: https://huggingface.co/ProsusAI/finbert ; https://huggingface.co/docs/transformers/installation] CPU choice is a recommendation for the current unverified-GPU environment, not a verified performance target. [ASSUMED]

### Per-headline and aggregate result

- Per headline: retain `positive`, `negative`, `neutral` probabilities and a categorical display label; map positive→Bullish, neutral→Neutral, negative→Bearish only for UI vocabulary. The opened mobile type contains [VERIFIED: `mobile/src/types/finpilot.ts:99-120`]  
  DATA_2bd671ea_START
  > `sentiment: 'Bullish' | 'Neutral' | 'Bearish';`
  DATA_2bd671ea_END
- Proposed aggregation: arithmetic mean each class probability across valid headlines; choose aggregate label by argmax of mean class probabilities, and signed score as `mean(p_positive - p_negative)` in `[-1, 1]`. Return headline count and never call these market-move probabilities. This deterministic aggregation formula is not prescribed by repo docs; confirm before locking. [ASSUMED]
- Zero valid headlines means `available: false`, no label/score, empty headline list. Do not invent Neutral as a result. [CITED: `docs/api-contracts.md` §1; ASSUMED for the exact response shape]

### API contract and client integration

The route already exists and the response model currently has `sentiment: dict | None = None`; the API contract allows sentiment to be null or explicitly unavailable. [VERIFIED: `backend/app/schemas/models.py:116-130`; `docs/api-contracts.md:12,103`]

**[ASSUMED: proposed, not frozen contract]** Keep the existing read-only analysis route and define a typed nested response (update Pydantic schema, `docs/api-contracts.md`, and TypeScript types together):

```json
{
  "sentiment": {
    "available": true,
    "label": "Bullish",
    "score": 0.21,
    "headline_count": 1,
    "model": "ProsusAI/finbert@<revision>",
    "as_of_session": "YYYY-MM-DD",
    "retrieved_at": "ISO-8601 UTC",
    "headlines": [{
      "id": "provider-id-or-stable-hash",
      "title": "source headline",
      "source": "publisher",
      "url": "source URL",
      "published_at": "ISO-8601 UTC",
      "sentiment": "Bullish",
      "probabilities": {"positive": 0.6, "negative": 0.1, "neutral": 0.3}
    }]
  }
}
```

The sample values above are [ASSUMED] placeholders for shape only, not model results. API docs say [VERIFIED: `docs/api-contracts.md:8-14`]  
DATA_38d05ac1_START
> “All timestamps: ISO 8601 with timezone for instants”
> “API changes require updating this document, TypeScript interfaces and both reviewers' approval.”
DATA_38d05ac1_END

The existing mobile analysis client tolerates null sentiment and maps it to `available: false`; `StockDetailScreen` already renders headline source/time and an unavailable-state message. Extend that existing typed path to show probability/provenance only if desired; do not introduce a separate endpoint or client news provider. [VERIFIED: `mobile/src/services/api.ts:395-471`; `mobile/src/screens/StockDetailScreen.tsx:868-948`]

### Caching and failure boundaries

- Reuse a process-level model singleton; never reload/download model weights per headline or request. [ASSUMED]
- Add bounded in-memory TTL caches for source results and inference outputs; key inference by normalized text hash plus model revision and avoid persisting headline text unless provider terms permit it. Existing market cache is 5-minute in-memory (`CACHE_TTL_SECONDS = 300.0`). [VERIFIED: `backend/app/services/market_data.py:22`; ASSUMED for sentiment cache policy]
- Keep source and model errors isolated from stock analysis: return explicit unavailable sentiment, preserve technical response, and record a reason/status for logs without leaking raw exceptions. Apply a provider-supported timeout and bounded headline batch; the yfinance reference documents `count` and `tab` arguments, so provider-specific timeout support remains to be confirmed after provider selection. [CITED: yfinance API reference; ASSUMED: fallback pattern and timeout policy]
- `transformers` [ASSUMED package recommendation; WARNING: SUS] supports offline loading only after files are cached/downloaded; use `local_files_only=True` or `HF_HUB_OFFLINE=1` in deterministic/offline test mode. [CITED: https://huggingface.co/docs/transformers/installation]

## Don't Hand-Roll

| Problem | Don't build | Use instead | Why |
|---|---|---|---|
| Wordpiece tokenization and financial-language classification | Custom tokenizer or keyword sentiment rules | The pinned FinBERT tokenizer/classification head | Model card supplies an English financial classifier and three-class softmax output. [CITED: https://huggingface.co/ProsusAI/finbert] |
| Headline provenance and point-in-time alignment | Assume title date/current fetch time is publication time | Provider timestamp normalization and an explicit as-of cutoff | FR-15 forbids future-published historical features. [VERIFIED: `docs/SRS.md:41`] |
| News entitlement/coverage | Scrape or redistribute headlines without terms review | Provider-approved adapter or clearly labeled local demo fixture | D-04 and data-feasibility docs require source, URL, time and permissible use. [VERIFIED: `docs/P0_CHECKLIST.md:27`; `docs/data-feasibility-results.md:16`] |

## Common Pitfalls

- **Treating a latest-news endpoint as historical coverage:** yfinance docs characterize the endpoint as latest-first and it was empty in the recorded AAPL check; historical archive completeness remains unproven, so do not backfill historical features from current news. [CITED: yfinance API reference; VERIFIED: `docs/data-feasibility-results.md:16`; ASSUMED: completeness is unresolved]
- **Future leakage at session boundary:** compare timezone-aware publication instants to a defined cutoff, not date-only strings; write before/equal/after boundary tests. [VERIFIED: `docs/SRS.md:41`; ASSUMED for exact test cases]
- **Probability/label mismatch:** all three outputs need mapping by label, class score should sum approximately to 1, and aggregate sentiment is not the stock-direction model's probability. [CITED: FinBERT model card; ASSUMED for assertion tolerance]
- **Slow startup or request timeout:** model weights alone are ~418 MiB and tokenizer/framework initialization adds work; lazily or lifespan-load once, expose unavailable on load failure, and benchmark locally. Existing mobile request passes timeout `12000` to `fetchJson`. [CITED: model tree URL above; VERIFIED: `mobile/src/services/api.ts:441` — `...analysis`, { method: 'GET' }, 12000)]
- **Mock data presented as model output:** offline sample headlines are generated by `buildStockAnalysisFromBars`; it computes label/score from counts and sets model string `'FinBERT (session headlines)'`. Keep sample/demo status visible and never let this imply real FinBERT inference. [VERIFIED: `mobile/src/data/sampleData.ts:223-239,355-408`]

## Validation Architecture

### Test framework

| Property | Value |
|---|---|
| Framework | pytest 8.3.5 detected [VERIFIED: environment probe] |
| Existing suite | `backend/tests/test_p1_mvp.py`; backend fixtures use FastAPI `TestClient` and synthetic OHLCV [VERIFIED: `backend/tests/conftest.py`; `backend/tests/test_p1_mvp.py`] |
| Quick run | `cd backend; python -m pytest tests/test_p1_mvp.py -q` [ASSUMED command; verify from repo root/PowerShell] |
| Mobile typecheck | `cd mobile; npm run typecheck` [VERIFIED: `mobile/package.json` script is `tsc --noEmit`] |

### Phase requirements → test map

| Requirement | Behavior | Test type / command | Exists? |
|---|---|---|---|
| FR-14 | Positive, negative, neutral headline outputs; all probabilities finite/in-range and sum to ~1; aggregate and per-headline labels agree | Unit + API tests; add tests under `backend/tests/` | ❌ |
| FR-14 | Source/timestamp/headline serialization and unavailable response with no valid news or model | API test using injected fake provider/classifier; no network/model download | ❌ |
| FR-15 | Strictly pre-cutoff timestamp is included; equal/after cutoff excluded; timezone offsets normalize to same instant | Deterministic unit test | ❌ |
| FR-15 | Mobile renders unavailable and provider-backed state without assuming local mock inference | Typecheck plus manual/UI assertion | ❌ |

Existing T-16 test asserts `body["sentiment"] is None`; update it for the Phase 12 explicit unavailable response while retaining the invariant that core stock analysis succeeds. A targeted search across `backend/tests` found this as the only current sentiment/headline match. [VERIFIED: `backend/tests/test_p1_mvp.py:157-160`; `docs/testing.md:36`; session search]

**Determinism:** fake provider and classifier in all ordinary tests; no Hub download, remote news, sleeps, or real sentiment prose assertions. Test model semantics separately with one optional local smoke test after a human-gated model download. [ASSUMED]

## Environment Availability

| Dependency | Required by | Available | Version / observation | Fallback |
|---|---|---:|---|---|
| Python | Backend inference | Yes | 3.11.2 [VERIFIED: environment probe] | — |
| PyTorch / Transformers | Local FinBERT | No | Modules absent; package audit SUS [VERIFIED: environment probe and legitimacy check] | Keep API sentiment unavailable; proceed with technical analysis until a human approves install. |
| yfinance | Candidate latest-news adapter | Python module available; news not guaranteed | AAPL `get_news(count=10)` returned `[]` in recorded test. [VERIFIED: environment probe; `docs/data-feasibility-results.md:16`] | Approved dated manual demo fixture or explicit unavailable result; do not assume credentials/provider. |
| FinBERT model files / Hub access | Model inference | Not probed | Model file is ~418 MiB; network reachability/cache state not checked. [CITED: official model tree URL above] | Pre-download only after license and package approval; tests inject fake classifier. |
| GPU tooling | Optional acceleration | `nvidia-smi` command absent | GPU presence itself is unknown. [VERIFIED: environment probe] | CPU path is proposed; benchmark before setting latency target. [ASSUMED] |
| pytest | Backend tests | Yes | 8.3.5 [VERIFIED: environment probe] | — |

### Security domain

OWASP ASVS 5.0 category names below are checked against the official index. [CITED: https://github.com/OWASP/ASVS/tree/master/5.0/en]

| ASVS 5.0 category | Applies | Phase control |
|---|---|---|
| V1 Encoding and Sanitization | Yes | Treat provider headlines as untrusted; render plain text, never markup. [CITED: official ASVS 5.0 index above; ASSUMED for app-specific mapping] |
| V2 Validation and Business Logic | Yes | Validate ticker mapping, timestamp parsing, URL scheme, title bounds, and the publication cutoff. [CITED: official ASVS 5.0 index above; ASSUMED for app-specific mapping] |
| V4 API and Web Service | Yes | Bound request work, validate response schema, preserve unavailable fallback, and do not expose raw provider errors. [CITED: official ASVS 5.0 index above; ASSUMED for app-specific mapping] |
| V6 Authentication / V7 Session Management / V8 Authorization | No new auth/session behavior intended | Keep scope to stock-analysis data; do not add news credentials or tokens to mobile. [ASSUMED] |
| V11 Cryptography / V12 Secure Communication | No custom crypto; transport control depends on deployment | Do not invent signing/encryption; use TLS outside the existing local-demo network. [CITED: official ASVS 5.0 index above; ASSUMED for deployment mapping] |
| V14 Data Protection / V16 Security Logging and Error Handling | Yes | Review publisher terms before caching; log status without headline secrets/raw exception details. [CITED: official ASVS 5.0 index above; ASSUMED for app-specific mapping] |

The OWASP ASVS describes security verification as covering technical controls against vulnerabilities including XSS and SQL injection. [CITED: https://asvs.owasp.org/]

## Assumptions Log

| # | Claim/decision needing confirmation | Risk if wrong |
|---|---|---|
| A1 | Provider remains unset until owner chooses permitted data source; yfinance latest-news or manual fixtures are not presumed sufficient. | No real dated headlines; sentiment unavailable and FR-14 demo requires an approved fixture/provider. |
| A2 | Arithmetic mean of per-headline probabilities is acceptable aggregate; signed score is mean positive-minus-negative. | Alternative weighting/tie policy changes user-facing score and later model feature. |
| A3 | Model weights may be used for this educational project under the stated non-commercial license; confirm use and attribution before bundling or distributing. | License conflict, especially if use becomes commercial. |
| A4 | Package legitimacy SUS verdicts can be resolved via human checkpoint before installing `transformers`/`torch`. | Phase implementation is blocked until dependencies are approved or a permitted alternative is selected. |
| A5 | Provider-specific timeout, cache TTL, headline cap, stale-result policy, and model-load policy need explicit choices and local timing tests. | Request exceeds client timeout or stale/duplicate content is misleading. |
| A6 | Proposed normalization rules, exact after-close cutoff/settlement buffer, ticker-linkage acceptance, and CPU device choice are recommendations rather than locked repo decisions. | News may be admitted at the wrong point in time or mapped to the wrong company; CPU latency may exceed the UI budget. |
| A7 | The proposed nested API object, field names, sample values, and unavailable representation are not yet a signed contract. | Backend and mobile schemas diverge or sample scores are mistaken for live results. |
| A8 | The aggregate formula, tie behavior, score tolerance, and headline count are not frozen. | UI score or Phase 13 feature values shift between versions. |
| A9 | ASVS category applicability and the app-specific controls in the security table are mapping recommendations; deployment/auth scope may change. | Security review omits controls required by the actual deployment. |
| A10 | Fake provider/classifier injection is the intended deterministic test seam; proposed quick test command should be confirmed from the invoking shell. | Tests could unexpectedly require network/model downloads or fail due to working-directory assumptions. |

## Research Questions — Planning Dispositions

These dispositions resolve what the implementation plan may safely do; they do **not** substitute for the explicit owner approvals required by Task 12-00.

1. **Permitted dated-headline source:** No live provider is selected for Phase 12 planning. Keep collection behind an injectable provider boundary; until the owner records source terms, timestamp quality, ticker association, and rights, return sentiment as unavailable. Do not infer historical coverage from yfinance's latest-first endpoint. [VERIFIED: `docs/P0_CHECKLIST.md:27`; `docs/data-feasibility-results.md:16`; CITED: yfinance API reference]
2. **FinBERT license:** Treat use of the ProsusAI/finbert weights under CC BY-NC-SA 4.0 as **not approved by default**. Plan deterministic fake-classifier tests and an unavailable runtime path; do not install packages or download weights unless the owner explicitly approves the exact versions and license scope. [CITED: https://huggingface.co/ProsusAI/finbert]
3. **Aggregation and cutoff:** Use arithmetic mean class probabilities, mean(positive − negative), and neutral for ties as the proposed aggregate. Use strict `published_at < cutoff` as a conservative comparator candidate. The owner must approve or replace both policies, plus the exact exchange-session cutoff, in Task 12-00 before either is treated as the enabled API/data contract; otherwise keep real sentiment unavailable. [ASSUMED]

## Sources

### Primary

- `.planning/ROADMAP.md` Phase 12; `.planning/STATE.md`; `.planning/REQUIREMENTS.md`; `docs/SRS.md`, `docs/P0_CHECKLIST.md`, `docs/data-feasibility-results.md`, `docs/api-contracts.md`, `docs/data-and-ml.md`, `docs/architecture.md`, `docs/testing.md`.
- Backend: `backend/app/api/routes.py`, `backend/app/schemas/models.py`, `backend/app/services/market_data.py`, `backend/tests/test_p1_mvp.py`.
- Mobile: `mobile/src/services/api.ts`, `mobile/src/types/finpilot.ts`, `mobile/src/screens/StockDetailScreen.tsx`, `mobile/src/data/sampleData.ts`.
- FinBERT model card and model tree: https://huggingface.co/ProsusAI/finbert ; https://huggingface.co/api/models/ProsusAI/finbert/tree/main?recursive=true&expand=true
- Transformers pipeline/install docs: https://huggingface.co/docs/transformers/main_classes/pipelines ; https://huggingface.co/docs/transformers/installation
- yfinance API docs: https://ranaroussi.github.io/yfinance/reference/api/yfinance.Ticker.get_news.html
- OWASP ASVS 5.0 category index: https://github.com/OWASP/ASVS/tree/master/5.0/en

### Confidence breakdown

- Repo contract and integration boundaries: HIGH — source-of-truth files opened this session.
- Model behavior, licensing and size: HIGH — official Hugging Face model card/API.
- News coverage, aggregation, timeout/cache policy: MEDIUM/LOW — current feasibility observation is empty; provider and implementation policy remain unconfirmed.
- Package readiness: LOW — legitimacy seam flags both candidate dependencies SUS.

**Research date:** 2026-12-04  
**Valid until:** 2027-01-03 for stable architecture; recheck provider terms, model revision/license, and package legitimacy before installation.
