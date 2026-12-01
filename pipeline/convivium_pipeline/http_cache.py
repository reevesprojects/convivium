"""Disk-cached HTTP helper with polite User-Agent for Perseus, Wikisource, and Sefaria."""

from __future__ import annotations

import hashlib
from pathlib import Path
import httpx

CACHE_DIR = Path(__file__).resolve().parents[1] / ".cache"
DEFAULT_HEADERS = {
    "User-Agent": "Convivium/2.0 (https://github.com/convivium; digital-humanities-corpus) httpx/0.27"
}


def cached_get_bytes(url: str, params: dict | None = None, timeout: float = 30.0) -> bytes:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    key_raw = url + ("?" + "&".join(f"{k}={v}" for k, v in sorted((params or {}).items())) if params else "")
    digest = hashlib.sha256(key_raw.encode("utf-8")).hexdigest()[:24]
    cache_file = CACHE_DIR / f"{digest}.bin"
    if cache_file.exists() and cache_file.stat().st_size > 0:
        return cache_file.read_bytes()

    with httpx.Client(headers=DEFAULT_HEADERS, timeout=timeout, follow_redirects=True) as client:
        resp = client.get(url, params=params)
        resp.raise_for_status()
        cache_file.write_bytes(resp.content)
        return resp.content
