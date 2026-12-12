"""Read selected FNSPID price files over HTTP Range without downloading its full ZIP.

FNSPID is CC BY-NC 4.0. Keep retrieved price files under ignored ml/datasets/.
"""

from __future__ import annotations

import argparse
from io import BufferedIOBase
from pathlib import Path
import re
import zipfile

import requests


ARCHIVE_URL = "https://huggingface.co/datasets/Zihan1004/FNSPID/resolve/main/Stock_price/full_history.zip"
ROOT = Path(__file__).resolve().parents[2]


class RemoteRangeFile(BufferedIOBase):
    def __init__(self, url: str) -> None:
        self.url = url
        self.session = requests.Session()
        response = self.session.get(url, headers={"Range": "bytes=0-0"}, timeout=90)
        response.raise_for_status()
        if response.status_code != 206 or "Content-Range" not in response.headers:
            raise RuntimeError("Remote archive does not support byte ranges")
        self.size = int(response.headers["Content-Range"].rsplit("/", 1)[1])
        self.position = 0
        self.buffer_start = -1
        self.buffer = b""

    def seekable(self) -> bool:
        return True

    def readable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.position

    def seek(self, offset: int, whence: int = 0) -> int:
        if whence == 0:
            self.position = offset
        elif whence == 1:
            self.position += offset
        elif whence == 2:
            self.position = self.size + offset
        else:
            raise ValueError("Invalid seek mode")
        if not 0 <= self.position <= self.size:
            raise ValueError("Seek outside archive")
        return self.position

    def read(self, n: int = -1) -> bytes:
        if n < 0:
            n = self.size - self.position
        n = min(n, self.size - self.position)
        if n == 0:
            return b""
        output = bytearray()
        while len(output) < n:
            buffer_offset = self.position - self.buffer_start
            if not (0 <= buffer_offset < len(self.buffer)):
                end = min(self.size - 1, self.position + max(1_000_000, n - len(output)) - 1)
                response = self.session.get(
                    self.url,
                    headers={"Range": f"bytes={self.position}-{end}"},
                    timeout=120,
                )
                response.raise_for_status()
                if response.status_code != 206 or len(response.content) != end - self.position + 1:
                    raise RuntimeError("Remote archive returned an incomplete range")
                self.buffer_start = self.position
                self.buffer = response.content
                buffer_offset = 0
            taken = min(n - len(output), len(self.buffer) - buffer_offset)
            output.extend(self.buffer[buffer_offset:buffer_offset + taken])
            self.position += taken
        return bytes(output)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tickers", nargs="*", help="Ticker symbols to extract")
    parser.add_argument("--list", action="store_true", help="Show the first archive member names")
    parser.add_argument("--output", type=Path, default=ROOT / "ml" / "datasets" / "fnspid_prices")
    args = parser.parse_args()
    with zipfile.ZipFile(RemoteRangeFile(ARCHIVE_URL)) as archive:
        names = archive.namelist()
        if args.list:
            print("\n".join(names[:30]))
            print(f"{len(names)} archive members")
            return
        args.output.mkdir(parents=True, exist_ok=True)
        for ticker in args.tickers:
            symbol = ticker.upper()
            if not re.fullmatch(r"[A-Z]{1,5}", symbol):
                raise ValueError(f"Invalid ticker: {ticker}")
            matches = [name for name in names if Path(name).stem.upper() == symbol and name.lower().endswith(".csv")]
            if len(matches) != 1:
                print(f"{symbol}: no unique CSV member")
                continue
            data = archive.read(matches[0])
            destination = args.output / f"{symbol}.csv"
            destination.write_bytes(data)
            print(f"{symbol}: {len(data)} bytes -> {destination}")


if __name__ == "__main__":
    main()
