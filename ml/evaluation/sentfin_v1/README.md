# FinPilot · SEntFiN classifier v1

FinPilot can run a compact, locally trained classifier on top of the original ProsusAI FinBERT encoder. It scores positive, negative and neutral headline sentiment. The existing stock-direction estimator has not changed.

![Held-out sentiment comparison](comparison.png)

## Enable or roll back

Install the optional dependencies and approved encoder once from the repository root. Skip the download if your existing snapshot is already configured.

```powershell
python -m pip install -r backend/requirements-sentiment.txt
python ml/download_finbert.py
```

Before starting the backend, set the model in that same PowerShell window.

```powershell
$env:FINPILOT_SENTIMENT_MODEL = "sentfin-v1"
```

Start the backend as described in [RUN.md](../../../RUN.md). Keep your existing FINPILOT_HEADLINES_CSV import configured. The app still requires recent, ticker-specific headlines with publication dates. The research dataset is not a live news feed. Stock Details displays the model name FinPilot/sentfin-v1 and its weight digest when sentiment is available. The encoder runs locally on CPU. The trained weights are supplied as a small JSON file in the backend, with integrity and label-order checks.

To restore the default, set FINPILOT_SENTIMENT_MODEL to `finbert` and restart the backend. A missing or invalid opt-in classifier disables the optional sentiment result. It does not silently switch models.

## Evidence and limitations

| Metric | Original FinBERT | Trained classifier |
| --- | ---: | ---: |
| Correct out of 1,172 | 856 | 972 |
| Accuracy | 73.04% | 82.94% |
| Macro F1 | 0.7326 | 0.8290 |
| Log loss | 0.7160 | 0.4430 |

On the same test cases, 167 errors were corrected and 51 new errors appeared. The accuracy gain was 9.90 percentage points. A paired bootstrap over headlines with 3,000 samples produced a 95% interval of +7.5 to +12.3 percentage points. This reflects test-sample uncertainty only. The test is a random, stratified split of single-entity Indian financial news. Similar stories or companies may appear across splits. Validate on recent target-market headlines before enabling by default. These results do not measure US-market performance or stock-price prediction accuracy.

## Training and reproduction

Open [FinBERT_SEntFiN.ipynb](../../notebooks/FinBERT_SEntFiN.ipynb) in Colab, choose T4 GPU and run the cells. The notebook fetches pinned public inputs and verifies checksums. It exports the classifier and report. Seeds and versions are recorded in [evaluation.json](evaluation.json). Different GPU libraries can produce slightly different results. Treat a rerun as a new candidate. Recheck its metrics, digest and CPU parity before updating the release.

- Data source is [SEntFiN](https://github.com/pyRis/SEntFiN/tree/eba43610fe3cb57a3e5773cd6c037da1f8992ad5) by Ankur Sinha, Satishwar Kedas, Rishu Kumar and Pekka Malo. See the [paper](https://arxiv.org/abs/2305.12257) and [MIT notice](SEntFiN-LICENSE.txt). Raw headlines are not bundled.
- Of 10,753 rows, 13 annotations failed parsing. Single-entity filtering retained 7,906 rows. Grouping normalized templates, keeping one per group and excluding label conflicts left 7,807 examples. The splits contain 5,464 training, 1,171 validation and 1,172 test cases.
- The [FinBERT](https://huggingface.co/ProsusAI/finbert) encoder was frozen. The new linear head uses the final CLS representation and masked token mean. AdamW trained 4,611 parameters on a Tesla T4 for 25 epochs. Validation macro F1 selected epoch 13 before the test comparison. The original model and the new head used the same encoder outputs. No customer or portfolio data was used.
- [Comparison CSV](comparison.csv) includes class recalls. [Validation history](validation.csv) contains epoch metrics. The JSON report includes confusion matrices, split hashes, package versions and reference outputs for the CPU parity test.

Run `python -m pytest backend/tests/test_sentfin.py -q` to verify the snapshot. Local parity requires the optional dependencies and the approved FinBERT weights.
