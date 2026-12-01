"""Perseus Digital Library / Open Greek & Latin TEI-XML harvester (Epic & Drama)."""

from __future__ import annotations

import re
from lxml import etree

from ..http_cache import cached_get_bytes

PERSEUS_SOURCES = {
    "homer-odyssey": {
        "urn_prefix": "urn:cts:greekLit:tlg0012.tlg002",
        "source_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg002/tlg0012.tlg002.perseus-grc2.xml",
        "pivot_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg002/tlg0012.tlg002.perseus-eng3.xml",
        "pivot_id": "murray_loeb",
        "pivot_name": "A. T. Murray (1919 Loeb)",
        "pivot_year": "1919",
        "pivot_format": "Prose",
        "second_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg002/tlg0012.tlg002.perseus-eng4.xml",
        "second_id": "butler",
        "second_name": "Samuel Butler (1900)",
        "second_year": "1900",
        "second_format": "Prose",
        "second_mode": "prose",
    },
    "homer-iliad": {
        "urn_prefix": "urn:cts:greekLit:tlg0012.tlg001",
        "source_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg001/tlg0012.tlg001.perseus-grc2.xml",
        "pivot_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg001/tlg0012.tlg001.perseus-eng3.xml",
        "pivot_id": "murray_loeb",
        "pivot_name": "A. T. Murray (1919 Loeb)",
        "pivot_year": "1919",
        "pivot_format": "Prose",
        "second_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0012/tlg001/tlg0012.tlg001.perseus-eng4.xml",
        "second_id": "butler",
        "second_name": "Samuel Butler (1898)",
        "second_year": "1898",
        "second_format": "Prose",
        "second_mode": "prose",
    },
    "virgil-aeneid": {
        "urn_prefix": "urn:cts:latinLit:phi0690.phi003",
        "source_url": "https://raw.githubusercontent.com/PerseusDL/canonical-latinLit/master/data/phi0690/phi003/phi0690.phi003.perseus-lat2.xml",
        "pivot_url": "https://raw.githubusercontent.com/PerseusDL/canonical-latinLit/master/data/phi0690/phi003/phi0690.phi003.perseus-eng2.xml",
        "pivot_id": "williams",
        "pivot_name": "Theodore C. Williams (1910)",
        "pivot_year": "1910",
        "pivot_format": "Verse",
        "pivot_mode": "verse",
    },
    "sophocles-oedipus": {
        "urn_prefix": "urn:cts:greekLit:tlg0011.tlg004",
        "source_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0011/tlg004/tlg0011.tlg004.perseus-grc2.xml",
        "pivot_url": "https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0011/tlg004/tlg0011.tlg004.perseus-eng2.xml",
        "pivot_id": "jebb",
        "pivot_name": "Sir Richard Jebb (1887)",
        "pivot_year": "1887",
        "pivot_format": "Prose",
        "pivot_mode": "prose",
    },
}


def parse_perseus_book_lines(xml_bytes: bytes, book_num: int | None = 1) -> list[dict]:
    """Extract canonical numbered <l> lines from a Perseus TEI-XML book (or full play if book_num is None)."""
    root = etree.fromstring(xml_bytes)
    ns = {"tei": "http://www.tei-c.org/ns/1.0"}

    if book_num is None:
        container = root
    else:
        divs = (
            root.xpath(f"//tei:div[@type='textpart' and @subtype='book' and @n='{book_num}']", namespaces=ns)
            or root.xpath(f"//div[@type='textpart' and @subtype='book' and @n='{book_num}']")
            or root.xpath(f"//tei:div[@n='{book_num}']", namespaces=ns)
        )
        if not divs:
            return []
        container = divs[0]

    lines: list[dict] = []
    l_els = container.xpath(".//tei:l", namespaces=ns) or container.xpath(".//l")
    prefix = f"{book_num}." if book_num is not None else ""

    for idx, el in enumerate(l_els, start=1):
        raw_n = el.get("n") or str(idx)
        m = re.search(r"\d+", raw_n)
        line_num = int(m.group(0)) if m else idx
        text = re.sub(r"\s+", " ", "".join(el.itertext())).strip()
        if text:
            lines.append({"ref": f"{prefix}{line_num}", "line_num": line_num, "text": text})
    return lines


def parse_perseus_prose_sentences(xml_bytes: bytes, book_num: int | None = 1) -> list[str]:
    """Extract clean prose sentences from a Perseus TEI-XML translation."""
    root = etree.fromstring(xml_bytes)
    ns = {"tei": "http://www.tei-c.org/ns/1.0"}

    if book_num is None:
        container = root.xpath(".//tei:body", namespaces=ns)[0] if root.xpath(".//tei:body", namespaces=ns) else root
    else:
        divs = (
            root.xpath(f"//tei:div[@type='textpart' and @subtype='book' and @n='{book_num}']", namespaces=ns)
            or root.xpath(f"//div[@n='{book_num}']")
        )
        if not divs:
            return []
        container = divs[0]

    for note in container.xpath(".//tei:note", namespaces=ns) + container.xpath(".//note"):
        parent = note.getparent()
        if parent is not None:
            parent.remove(note)

    raw_text = re.sub(r"\s+", " ", "".join(container.itertext())).strip()
    raw_text = re.sub(r"\[\d+\]\s*", "", raw_text)
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z“\"])", raw_text) if len(s.strip()) > 12]


def fetch_perseus_work_xmls(work_id: str) -> tuple[bytes, bytes, bytes | None]:
    cfg = PERSEUS_SOURCES[work_id]
    src_xml = cached_get_bytes(cfg["source_url"])
    piv_xml = cached_get_bytes(cfg["pivot_url"])
    sec_xml = cached_get_bytes(cfg["second_url"]) if cfg.get("second_url") else None
    return src_xml, piv_xml, sec_xml
