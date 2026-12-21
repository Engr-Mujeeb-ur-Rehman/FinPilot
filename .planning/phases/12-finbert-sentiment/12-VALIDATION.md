---
phase: "12"
slug: "finbert-sentiment"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-04"
---

# Phase 12 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pytest 8.3.5; TypeScript compiler |
| **Config file** | `backend/tests/conftest.py`; `mobile/tsconfig.json` |
| **Quick run command** | `python -m pytest backend/tests/test_sentiment.py -q` |
| **Full suite command** | `python -m pytest backend/tests -q` |
| **Estimated runtime** | ~60 seconds |

---

## Sampling Rate

- **After every task commit:** Run `python -m pytest backend/tests/test_sentiment.py -q`
- **After every plan wave:** Run `python -m pytest backend/tests -q` and `npm --prefix mobile run typecheck`
- **Before `/gsd-verify-work`:** Full backend suite and mobile typecheck must be green
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 12-01 | 01 | 1 | FR-14, FR-15 | T-12-01 | Accept valid, ticker-associated, timezone-aware headlines at or before the explicit approved cutoff; reject later records | unit | `python -m pytest backend/tests/test_sentiment.py -q` | ❌ W0 | ⬜ pending |
| 12-00 | 01 | 1 | FR-14, FR-15 | T-12-02, T-12-SC | Require explicit source, rights, package, model-license, cutoff, API, and resource-policy decisions before live data or model use | decision gate | `python -c "from pathlib import Path; p=Path('.planning/phases/12-finbert-sentiment/12-DECISIONS.md'); t=p.read_text(encoding='utf-8'); required=['Headline source:', 'Rights approval:', 'Historical coverage:', 'Timestamp quality and ticker association:', 'NYSE close cutoff:', 'API response shape:', 'Aggregation and tie policy:', 'Cache/timeout/headline bounds:', 'Model load strategy and revision:', 'transformers package/version verification:', 'torch package/version verification:', 'FinBERT license approval:']; assert all(x in t for x in required), 'unresolved Phase 12 decision gates'"` | ❌ W0 | ⬜ pending |
| 12-02 | 01 | 1 | FR-14, FR-15 | T-12-02, T-12-03, T-12-04, T-12-SC | Keep provider/model failures explicit and bounded; verify class probabilities, aggregation, caching, and no fabricated output | unit | `python -m pytest backend/tests/test_sentiment.py -q` | ❌ W0 | ⬜ pending |
| 12-03 | 02 | 2 | FR-14, FR-15 | T-12-05, T-12-08 | Preserve successful stock analysis and serialize approved sentiment/provenance without raw errors or unbounded response data | API | `python -m pytest backend/tests/test_sentiment.py backend/tests/test_p1_mvp.py -q` | ❌ W0 | ⬜ pending |
| 12-04 | 02 | 2 | FR-14 | T-12-06, T-12-07 | Render sentiment as plain text and distinguish sample/offline state from provider-backed FinBERT output | typecheck | `npm --prefix mobile run typecheck` | ✅ | ⬜ pending |

---

## Wave 0 Requirements

- [ ] `backend/tests/test_sentiment.py` — deterministic provider/classifier fakes and FR-14/FR-15 unit/API coverage
- [ ] Existing `backend/tests/conftest.py` fixtures — reuse the app/TestClient setup; do not require model downloads or news network access
- [ ] `transformers`, `torch`, or model weights — not required for Wave 0; install/download only after package and license approval

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Approved headline source returns dated, ticker-linked records with permitted reuse | FR-14, FR-15 | Current feasibility check found no AAPL headlines; source terms and historical coverage are unresolved | After choosing and approving a provider, verify returned source, URL, ticker, and timezone-aware publication timestamp for a known headline; confirm the provider's history/terms before using it for training |
| Real local FinBERT inference and mobile presentation | FR-14 | Model weights are large and package/license approval is pending; normal tests must stay offline and deterministic | After approval and model setup, run a local inference smoke test for positive, negative, and neutral examples, then open Stock Detail and verify probabilities, source/time, and unavailable behavior |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
