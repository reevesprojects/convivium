"""Standard Ebooks XHTML5 harvester for public-domain verse and prose translations."""

from __future__ import annotations

import re
import httpx
from bs4 import BeautifulSoup

STANDARD_EBOOKS_SOURCES = {
    "odyssey_butler_book_1": (
        "https://raw.githubusercontent.com/standardebooks/homer_the-odyssey_samuel-butler/"
        "master/src/epub/text/book-1.xhtml"
    ),
    "odyssey_pope_book_1": (
        "https://raw.githubusercontent.com/standardebooks/homer_the-odyssey_alexander-pope/"
        "master/src/epub/text/book-1.xhtml"
    ),
    "inferno_longfellow_canto_1": (
        "https://raw.githubusercontent.com/standardebooks/dante-alighieri_the-divine-comedy_henry-wadsworth-longfellow/"
        "master/src/epub/text/canto-1-1.xhtml"
    ),
    "inferno_longfellow_canto_2": (
        "https://raw.githubusercontent.com/standardebooks/dante-alighieri_the-divine-comedy_henry-wadsworth-longfellow/"
        "master/src/epub/text/canto-1-2.xhtml"
    ),
    "inferno_longfellow_canto_3": (
        "https://raw.githubusercontent.com/standardebooks/dante-alighieri_the-divine-comedy_henry-wadsworth-longfellow/"
        "master/src/epub/text/canto-1-3.xhtml"
    ),
}


def parse_standard_ebooks_xhtml(xhtml_text: str, mode: str = "auto") -> list[str]:
    """Parse a Standard Ebooks XHTML chapter into verse lines or prose sentences."""
    soup = BeautifulSoup(xhtml_text, "lxml")
    section = soup.find("section") or soup.body
    if section is None:
        return []

    # Remove headings and footnote markers
    for tag in section.find_all(["h1", "h2", "h3", "header", "a"]):
        if tag.name == "a" and "noteref" in " ".join(tag.get("epub:type", []) if isinstance(tag.get("epub:type"), list) else [str(tag.get("epub:type", ""))]):
            tag.decompose()
        elif tag.name in ("h1", "h2", "h3", "header"):
            tag.decompose()

    # Standard Ebooks marks verse lines with <span epub:type="z3998:verse"> / <p> containing <br/> or <span>
    verse_spans = section.select("p span")
    if mode == "verse" or (mode == "auto" and len(verse_spans) >= 20):
        lines: list[str] = []
        for p in section.find_all("p"):
            spans = p.find_all("span", recursive=False)
            if spans:
                for sp in spans:
                    txt = re.sub(r"\s+", " ", sp.get_text(" ", strip=True)).strip()
                    if txt:
                        lines.append(txt)
            else:
                for chunk in p.get_text("\n").split("\n"):
                    txt = re.sub(r"\s+", " ", chunk).strip()
                    if txt:
                        lines.append(txt)
        return lines

    # Prose mode: split paragraphs into clean sentences
    units: list[str] = []
    for p in section.find_all("p"):
        para = re.sub(r"\s+", " ", p.get_text(" ", strip=True)).strip()
        if not para:
            continue
        sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z“\"])", para) if len(s.strip()) > 6]
        units.extend(sents)
    return units


def fetch_standard_ebooks_chapter(url: str, mode: str = "auto", timeout: float = 20.0) -> list[str]:
    with httpx.Client(timeout=timeout, follow_redirects=True) as client:
        resp = client.get(url)
        resp.raise_for_status()
        return parse_standard_ebooks_xhtml(resp.text, mode=mode)
