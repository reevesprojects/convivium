"""Sefaria API harvester for Biblical Hebrew works (Genesis, Job, Psalms) with aligned English translations."""

from __future__ import annotations

import json
import re
from bs4 import BeautifulSoup

from ..http_cache import cached_get_bytes

SEFARIA_API = "https://www.sefaria.org/api/texts"


def _strip_html(s: str) -> str:
    txt = BeautifulSoup(s or "", "lxml").get_text(" ", strip=True)
    return re.sub(r"\s+", " ", txt).strip()


def fetch_sefaria_chapter(ref_name: str, eng_version: str | None = None) -> dict:
    """Fetch Hebrew + English verse arrays for a Sefaria chapter (e.g. 'Genesis.1', 'Psalms.23')."""
    params = {"context": "0", "pad": "0"}
    if eng_version:
        params["ven"] = eng_version
    raw = cached_get_bytes(f"{SEFARIA_API}/{ref_name}", params=params)
    data = json.loads(raw.decode("utf-8"))
    he_list = [_strip_html(v) for v in (data.get("he") or [])]
    en_list = [_strip_html(v) for v in (data.get("text") or [])]
    return {
        "ref": ref_name,
        "he": he_list,
        "en": en_list,
        "versionTitle": data.get("versionTitle") or (eng_version or "Sefaria English"),
    }
