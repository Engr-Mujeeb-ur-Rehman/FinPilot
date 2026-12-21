# Phase 12 Sentiment Decisions

**Recorded:** 2026-12-05
**Status:** Approved decisions recorded; live yfinance news remains unavailable.

## Headline source

- **Candidate selected:** yfinance ticker news, latest/recent headlines only.
- **Active source:** none. Live sentiment retrieval is unavailable because the project owner confirmed that express permission for automated Yahoo/yfinance news retrieval has not been obtained.
- **Evidence:** yfinance documents `Ticker.get_news` as returning the latest news, newest first: <https://ranaroussi.github.io/yfinance/reference/api/yfinance.Ticker.get_news.html>. The prior AAPL probe returned an empty list: `docs/data-feasibility-results.md`, DF-06.
- **Scope:** use historical OHLCV for the existing technical/risk path; use recent news for current sentiment only if a permitted source is later approved. Do not construct historical sentiment features, backtests, or training examples from yfinance's latest-only feed. FinBERT headline labels are sentiment, not market-risk or price-movement probabilities.
- **Provider calls:** none made for this checkpoint. Do not add a live yfinance news adapter or report sentiment as available until the required permission is obtained and recorded. Existing OHLCV behavior is outside this news-source decision and is unchanged.

## Rights approval

- **Outcome:** denied/unavailable for live yfinance news. The owner confirmed no express prior permission for automated retrieval and this app use.
- **Evidence:** Yahoo Terms of Service §2.4.9 prohibits automated access or collection without express prior permission: <https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html>. The yfinance README describes Yahoo Finance API use as intended for personal use and directs users to Yahoo terms: <https://github.com/ranaroussi/yfinance>.
- **Restrictions:** no live headline retrieval, caching, display, or retention through yfinance. No substitute provider is approved. A permitted demo source would need a separate explicit decision and must be clearly labeled.

## Historical coverage

- **Outcome:** latest/recent news only; historical news coverage is not established or approved.
- **Evidence:** yfinance's official `get_news` documentation says “latest news” and “newest first”; the recorded AAPL feasibility request returned `[]`.
- **Policy:** historical OHLCV remains available to the existing technical/risk path. Do not treat the latest-first news endpoint as a historical archive or use it for historical sentiment/backtesting.

## Timestamp quality and ticker association

- **Outcome:** not verified for live records; therefore unavailable for inference.
- **Evidence:** yfinance documents a per-ticker news method and article records, but no current response was obtained or validated because permission is absent. The prior feasibility check was empty.
- **Acceptance rule if a provider is later approved:** require explicit ticker association, nonblank title/source, a valid timezone-aware publication instant, and provenance fields including source and URL. Unknown or invalid metadata must remain unavailable, not be inferred.

## NYSE close cutoff

- **Approved rule:** inclusive at the official NYSE core-session close: accept `published_at <= cutoff`; reject later timestamps. Use the resolved session's date, `America/New_York`, no additional settlement buffer. Scheduled early-close sessions use the official early close (currently 1:00 p.m. ET).
- **Evidence:** NYSE Trading Hours and Holidays: <https://www.nyse.com/markets/hours-calendars>. The NYSE lists the core close at 4:00 p.m. ET and scheduled 1:00 p.m. ET early closes.
- **Implementation note:** the existing market-data completion check uses a 4:15 p.m. ET buffer and does not model early closes. Sentiment cutoff must be computed independently from the approved official exchange close; do not reuse that 4:15 p.m. value.
- **No settlement buffer** is included in the sentiment cutoff.

## API response shape

- **Approved:** retain the analysis route and expose an explicit unavailable state when sentiment cannot be computed. When available, return a typed sentiment object with availability/status and reason; aggregate label (`Bullish`, `Neutral`, or `Bearish`), signed score, headline count, model/revision, as-of session, retrieval instant; and per-headline provider ID, title, source, URL, ticker, publication instant, label, and positive/negative/neutral probabilities.
- **Availability:** because no permitted live news source is configured, current responses must remain unavailable even if the classifier is installed.

## Aggregation and tie policy

- **Approved:** arithmetic mean each class probability across valid headlines; aggregate label is the class with the highest mean probability; signed score is `mean(positive - negative)` in `[-1, 1]`; ties resolve to Neutral.
- **Empty result:** zero valid headlines means unavailable with no label or score; do not invent Neutral.
- **Interpretation:** these are headline sentiment values, not market-move probabilities.

## Cache/timeout/headline bounds

- **Approved starting bounds:** source cache TTL 300 seconds; inference cache TTL 300 seconds; provider timeout 3 seconds; at most 20 headlines; at most 512 title characters; at most 512 model tokens.
- **Activation:** all source-side bounds are inactive while the live provider is unavailable. Do not implement an unbounded or unenforceable request. If a future provider cannot enforce a three-second timeout, keep that provider unavailable until a bounded transport is selected.

## Model load strategy and revision

- **Approved:** lazy, thread-safe, process-local FinBERT loader; CPU execution; immutable reviewed model revision; local-files-only runtime loading. Requests must never download model files automatically.
- **Model:** `ProsusAI/finbert`.
- **Approved revision:** `0bc2ac10dda6929bcb1f77ccc43c7ec5c424f031`.
- **Evidence:** official model API identifies the revision, last-modified time, model architecture, and license: <https://huggingface.co/api/models/ProsusAI/finbert>. Official model card: <https://huggingface.co/ProsusAI/finbert>.
- **Download approval:** owner explicitly approved one local download of this exact revision for CPU inference. No weights have been downloaded as part of this decision record.

## transformers package/version verification

- **Approved exact pin:** `transformers==4.57.3`.
- **Verification:** official PyPI JSON reports Hugging Face's upstream project URL, Python `>=3.9`, production/stable classifier, and first upload on 2025-11-25. CPython-independent wheel SHA-256: `c77d353a4851b1880191603d36acb313411d3577f6e2897814f333841f7003f4`.
- **Evidence:** <https://pypi.org/project/transformers/4.57.3/>; upstream <https://github.com/huggingface/transformers>. Versioned installation documentation states PyTorch 2.2+ support: <https://huggingface.co/docs/transformers/v4.57.3/en/installation>.
- **Owner approval:** approved for implementation on 2026-12-05.

## torch package/version verification

- **Approved exact pin:** `torch==2.9.1`.
- **Verification:** official PyPI JSON reports the PyTorch upstream repository, Python `>=3.10`, production/stable classifier, and first upload on 2025-11-12. The CPython 3.11 Windows wheel SHA-256 is `0d06b30a9207b7c3516a9e0102114024755a07045f0c1d2f2a56b1819ac06bcb`.
- **Evidence:** <https://pypi.org/project/torch/2.9.1/>; upstream <https://github.com/pytorch/pytorch>.
- **Owner approval:** approved for implementation on 2026-12-05.
- **Selection note:** newer registry candidates (`transformers==5.26.0`, `torch==2.15.0`) had very recent publication signals and were not selected.

## FinBERT license approval

- **Outcome:** owner approved non-commercial educational use of the exact model revision on 2026-12-05, including attribution and share-alike obligations. Commercial use is not approved.
- **Evidence:** the official model API and card state CC BY-NC-SA 4.0: <https://huggingface.co/ProsusAI/finbert>.
- **Restriction:** do not use or distribute this model for commercial purposes. Preserve attribution and comply with the applicable share-alike terms for adaptations.
