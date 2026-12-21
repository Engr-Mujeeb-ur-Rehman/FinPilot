"""One-time download of the approved FinBERT revision for local-only inference."""

from pathlib import Path

from huggingface_hub import snapshot_download


REVISION = "0bc2ac10dda6929bcb1f77ccc43c7ec5c424f031"
DESTINATION = Path(__file__).resolve().parent / "artifacts" / "finbert"


def main() -> None:
    DESTINATION.mkdir(parents=True, exist_ok=True)
    snapshot_download(
        repo_id="ProsusAI/finbert",
        revision=REVISION,
        local_dir=DESTINATION,
        allow_patterns=[
            "config.json",
            "model.safetensors",
            "tokenizer_config.json",
            "special_tokens_map.json",
            "vocab.txt",
        ],
    )
    if not (DESTINATION / "config.json").is_file() or not (DESTINATION / "model.safetensors").is_file():
        raise RuntimeError("The approved model snapshot is incomplete")
    (DESTINATION / "FINPILOT_REVISION").write_text(REVISION + "\n", encoding="utf-8")
    print(f"Downloaded approved FinBERT revision to {DESTINATION}")


if __name__ == "__main__":
    main()
