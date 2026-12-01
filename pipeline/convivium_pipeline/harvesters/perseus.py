"""Perseus Digital Library / Open Greek & Latin TEI-XML harvester."""

from __future__ import annotations

import re
import httpx
from lxml import etree

PERSEUS_SOURCES = {
    "homer-odyssey": {
        "urn_prefix": "urn:cts:greekLit:tlg0012.tlg002",
        "source_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg002/tlg0012.tlg002.perseus-grc2.xml",
        "murray_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg002/tlg0012.tlg002.perseus-eng3.xml",
        "butler_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg002/tlg0012.tlg002.perseus-eng4.xml",
    },
    "homer-iliad": {
        "urn_prefix": "urn:cts:greekLit:tlg0012.tlg001",
        "source_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg001/tlg0012.tlg001.perseus-grc2.xml",
        "murray_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg001/tlg0012.tlg001.perseus-eng3.xml",
        "butler_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg001/tlg0012.tlg001.perseus-eng4.xml",
    },
}


def parse_perseus_book_lines(xml_bytes: bytes, book_num: int) -> list[dict]:
    """Extract canonical numbered lines from a Perseus TEI-XML epic book."""
    root = etree.fromstring(xml_bytes)
    ns = {"tei": "http://www.tei-c.org/ns/1.0"}

    # Try namespaced TEI first, then un-namespaced fallback
    book_divs = root.xpath(
        f"//tei:div[@type='textpart' and @subtype='book' and @n='{book_num}']",
        namespaces=ns,
    )
    if not book_divs:
        book_divs = root.xpath(f"//div[@type='textpart' and @subtype='book' and @n='{book_num}']")
    if not book_divs:
        book_divs = root.xpath(f"//tei:div[@n='{book_num}']", namespaces=ns)

    if not book_divs:
        return []

    book_el = book_divs[0]
    lines: list[dict] = []
    l_els = book_el.xpath(".//tei:l", namespaces=ns) or book_el.xpath(".//l")

    for idx, el in enumerate(l_els, start=1):
        raw_n = el.get("n") or str(idx)
        line_num_match = re.search(r"\d+", raw_n)
        line_num = int(line_num_match.group(0)) if line_num_match else idx
        text = re.sub(r"\s+", " ", "".join(el.itertext())).strip()
        if text:
            lines.append({
                "ref": f"{book_num}.{line_num}",
                "line_num": line_num,
                "text": text,
            })
    return lines


def parse_perseus_prose_sentences(xml_bytes: bytes, book_num: int) -> list[str]:
    """Extract clean prose sentences from a Perseus TEI-XML English translation book."""
    root = etree.fromstring(xml_bytes)
    ns = {"tei": "http://www.tei-c.org/ns/1.0"}
    book_divs = root.xpath(
        f"//tei:div[@type='textpart' and @subtype='book' and @n='{book_num}']",
        namespaces=ns,
    ) or root.xpath(f"//div[@n='{book_num}']")
    if not book_divs:
        return []

    # Strip <note> tags before extracting text
    book_el = book_divs[0]
    for note in book_el.xpath(".//tei:note", namespaces=ns) + book_el.xpath(".//note"):
        parent = note.getparent()
        if parent is not None:
            parent.remove(note)

    raw_text = re.sub(r"\s+", " ", "".join(book_el.itertext())).strip()
    # Strip leading card numbers like [1]
    raw_text = re.sub(r"\[\d+\]\s*", "", raw_text)
    sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z“\"])", raw_text) if len(s.strip()) > 12]
    return sents


def fetch_perseus_epic_book(work_id: str, book_num: int = 1, timeout: float = 30.0) -> tuple[list[dict], list[str], list[str]]:
    """Fetch Greek lines, Murray (1919) English pivot, and Butler (1900) English translation from Perseus TEI-XML."""
    cfg = PERSEUS_SOURCES[work_id]
    with httpx.Client(timeout=timeout, follow_redirects=True) as client:
        grc_resp = client.get(cfg["source_url"])
        grc_resp.raise_for_status()
        grc_lines = parse_perseus_book_lines(grc_resp.content, book_num)

        murray_resp = client.get(cfg["murray_url"])
        murray_resp.raise_for_status()
        murray_sents = parse_perseus_prose_sentences(murray_resp.content, book_num)

        butler_resp = client.get(cfg["butler_url"])
        butler_resp.raise_for_status()
        butler_sents = parse_perseus_prose_sentences(butler_resp.content, book_num)

    return grc_lines, murray_sents, butler_sents
