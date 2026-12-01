"""Wikisource MediaWiki API harvester for public-domain verse translations (Pope, Dryden, Longfellow)."""

from __future__ import annotations

import json
import re
from bs4 import BeautifulSoup

from ..http_cache import cached_get_bytes

WIKISOURCE_API = "https://en.wikisource.org/w/api.php"

WIKISOURCE_TITLES = {
    "odyssey_pope": lambda book: f"Odyssey (Pope)/Book {book}",
    "iliad_pope": lambda book: f"The Iliad of Homer (Pope)/Book {book}",
    "aeneid_dryden": lambda book: f"The Works of Virgil (Dryden)/Aeneis/Book {book}",
    "inferno_longfellow": lambda canto: f"Divine Comedy (Longfellow 1867)/Volume 1/Canto {canto}",
}


def parse_wikisource_verse_html(html: str) -> list[str]:
    """Extract clean verse lines from a Wikisource MediaWiki parsed HTML fragment."""
    soup = BeautifulSoup(html, "lxml")

    # Remove Wikisource navigation headers, page numbers, footnotes, edit links, tables
    for sel in [
        ".ws-noexport", ".mw-editsection", ".reference", ".references",
        ".pagenum", "sup", "table", "style", "script", ".headertemplate"
    ]:
        for el in soup.select(sel):
            el.decompose()

    # Wikisource wraps verse in div.poem
    poems = soup.select("div.poem")
    container = poems if poems else [soup.body or soup]

    lines: list[str] = []
    for block in container:
        for raw_line in block.get_text("\n").split("\n"):
            cleaned = re.sub(r"\[\d+\]", "", raw_line)
            cleaned = re.sub(r"\s+", " ", cleaned).strip()
            # Skip stray line-number-only lines like "10", "25", or "BOOK I."
            if not cleaned or re.fullmatch(r"[\d.\[\]]+", cleaned):
                continue
            if re.match(r"^(BOOK|CANTO|ARGUMENT)\b", cleaned, re.I) and len(cleaned) < 40:
                continue
            # Strip trailing line numbers sometimes attached to verse lines (e.g. "in arms. 10")
            cleaned = re.sub(r"\s+\d{1,4}$", "", cleaned).strip()
            if len(cleaned) >= 4:
                lines.append(cleaned)
    return lines


def fetch_wikisource_verse(series_key: str, num: int) -> list[str]:
    title = WIKISOURCE_TITLES[series_key](num)
    raw = cached_get_bytes(
        WIKISOURCE_API,
        params={"action": "parse", "page": title, "prop": "text", "format": "json"},
    )
    data = json.loads(raw.decode("utf-8"))
    html = data.get("parse", {}).get("text", {}).get("*", "")
    if not html:
        return []
    return parse_wikisource_verse_html(html)
