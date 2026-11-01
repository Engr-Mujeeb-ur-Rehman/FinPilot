# D-10 — Retraining and Promotion Thresholds

- **Decision:** Retrain after 60 new sessions with a 30-day cooldown. Promote only when balanced accuracy improves by at least 2% and Macro F1 does not decrease.
- **Owner/reviewers:** Both developers
- **Date:** 2026-11-01
- **Reason:** This prevents retraining on too little data and requires measurable improvement before promotion.
- **Consequence:** Candidate evaluation must use the same chronological holdout and retain rollback metadata.
