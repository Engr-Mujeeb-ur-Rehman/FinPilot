"""P0 market-data feasibility probe. Run locally: pip install -r scripts/requirements-data-probe.txt

Does not train models, store personal user data, or require a paid API.
Historical OHLCV might be unavailable due to provider issues / network restrictions.
"""
import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description="Test free historical stock OHLCV access")
    parser.add_argument("--ticker", default="AAPL", help="One stock symbol to test")
    parser.add_argument("--period", default="1y", help="Provider supported period, e.g. 1y")
    parser.add_argument("--output", default=None, help="Optional path for JSON report")
    args = parser.parse_args()

    report = {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "ticker": args.ticker.upper().strip(),
        "period": args.period,
        "provider": "yfinance",
        "auto_adjust": True,
        "status": "not_run",
    }

    try:
        import yfinance as yf
        required = {"Open", "High", "Low", "Close", "Volume"}
        ticker = yf.Ticker(report["ticker"])
        bars = ticker.history(period=args.period, interval="1d", auto_adjust=True, actions=False)
        if bars.empty:
            raise ValueError("Provider returned no rows; symbol may be invalid or data unavailable")
        missing = sorted(required.difference(set(bars.columns)))
        if missing:
            raise ValueError(f"Missing required columns: {missing}")
        if not bars.index.is_monotonic_increasing or not bars.index.is_unique:
            raise ValueError("Session index out of order or contains duplicates")
        if bars[list(required)].isna().any().any():
            raise ValueError("Some OHLCV fields are missing")
        report.update({
            "status": "pass",
            "rows": len(bars),
            "first_session": str(bars.index.min()),
            "last_session": str(bars.index.max()),
            "columns": [str(c) for c in bars.columns],
            "note": "Feasibility only: returned data is not necessarily real-time or exchange-grade.",
        })
    except Exception as exc:
        report.update({"status": "fail", "error": f"{type(exc).__name__}: {exc}"})

    print(json.dumps(report, indent=2))
    if args.output:
        output = Path(args.output)
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return 0 if report["status"] == "pass" else 1


if __name__ == "__main__":
    sys.exit(main())
