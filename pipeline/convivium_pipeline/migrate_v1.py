"""Migrate all 86 works, 102 authors, 1,107 translators, segments, and cruxes from Convivium v1 into SQLite."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

from .aligner import extract_phrase_alignments
from .schema import AlignmentSpan, DEFAULT_DB_PATH, get_connection, json_dumps

REPO_ROOT = Path(__file__).resolve().parents[2]

ARCHAIC_WORDS = {
    "thou", "thee", "thy", "thine", "ye", "hath", "doth", "art", "shalt", "wilt",
    "unto", "hast", "ere", "twixt", "o'er", "whilst", "wherefore", "thence",
    "hither", "thither", "methinks", "forsooth", "verily", "lo", "behold",
    "smote", "spake", "quoth", "nay", "yea", "canst", "wouldst", "shouldst", "dost",
}

CURATED_CRUXES = {
    "homer-odyssey": (
        "1.1",
        "polytropos",
        "The First Word: 'Polytropos' (πολύτροπον)",
        "Homer's very first adjective for Odysseus—polytropos ('many-turned')—sets the entire tone of a translation. Compare Emily Wilson's sharp 'complicated man', Fagles's rhythmic 'man of twists and turns', and Lattimore's literal 'man of many ways'.",
    ),
    "homer-iliad": (
        "1.1",
        "menis",
        "The Opening Word: 'Mēnis' (Μῆνιν — Wrath / Rage)",
        "Mēnis is not ordinary anger—it is cosmic, god-like wrath. Notice whether each translator leads immediately with 'Rage' or 'Wrath' or softens the opening with English syntax.",
    ),
    "virgil-aeneid": (
        "1.1",
        "arma-virumque",
        "Arma virumque cano — 'Arms and the Man'",
        "The most famous opening line in Latin literature balances epic war ('arma') with human destiny ('virum'). Translators choose between stately classical resonance (Dryden, Mandelbaum) and lean urgency (Fagles, Ruden, Bartsch).",
    ),
    "dante-inferno": (
        "1.1",
        "dark-wood",
        "Nel mezzo del cammin — Entering the Dark Wood",
        "Dante's interlocking terza rima creates a classic dilemma: keep strict rhyming music (Ciardi, Sayers, Pinsky) or sacrifice rhyme for crystalline literal imagery and speed (Mandelbaum, Hollander, Kirkpatrick)?",
    ),
    "beowulf": (
        "1",
        "hwaet",
        "Hwæt! — The Storyteller's Call to Attention",
        "The single syllable 'Hwæt!' is the ultimate litmus test of a Beowulf translation—from Victorian 'Lo!' (Gummere), to Seamus Heaney's famous Irish 'So.', to Maria Dahvana Headley's modern 'Bro!'.",
    ),
    "horace-odes-1-11": (
        "1.11.8",
        "carpe-diem",
        "Carpe diem — 'Seize / Pluck the Day'",
        "Latin 'carpere' literally means to pluck ripe fruit, not aggressively grab. Watch how translators balance Horace's tender Epicurean urgency against the famous English idiom.",
    ),
    "bible-genesis": (
        "1.1",
        "bereshit",
        "Bereshit — 'In the beginning' vs. 'When God began'",
        "Compare the majestic cadence of the King James Version against Robert Alter's and Everett Fox's Hebraic syntax ('When God began to create...'), preserving the Hebrew subordinate clause.",
    ),
}


def parse_year_sort(date_str: str) -> int:
    if not date_str:
        return 0
    is_bce = bool(re.search(r"\b(BCE|BC)\b", date_str, re.I))
    is_century = bool(re.search(r"century", date_str, re.I))
    nums = re.findall(r"\d+", date_str)
    if not nums:
        return 0
    first = int(nums[0])
    if is_century:
        return -(first * 100 - 50) if is_bce else (first - 1) * 100 + 50
    return -first if is_bce else first


def language_meta(language: str) -> tuple[str, str]:
    low = (language or "").lower()
    if "greek" in low:
        return "grc", "ltr"
    if "latin" in low:
        return "la", "ltr"
    if "hebrew" in low:
        return "he", "rtl"
    if "sanskrit" in low:
        return "sa", "ltr"
    if "akkadian" in low:
        return "akk", "ltr"
    if "chinese" in low:
        return "zh", "ltr"
    if "persian" in low:
        return "fa", "ltr"
    if "italian" in low:
        return "it", "ltr"
    if "french" in low or "franco" in low:
        return "fr", "ltr"
    if "spanish" in low:
        return "es", "ltr"
    if "portuguese" in low:
        return "pt", "ltr"
    if "german" in low:
        return "de", "ltr"
    if "russian" in low:
        return "ru", "ltr"
    if "norwegian" in low:
        return "no", "ltr"
    return "en", "ltr"


def profile_edition(ed: dict, segments: list[dict], all_trans_ids: list[str]) -> dict:
    yr_match = re.search(r"\d{4}", str(ed.get("year") or ""))
    yr = int(yr_match.group(0)) if yr_match else 1970
    meta = f"{ed.get('name','')} {ed.get('format','')} {ed.get('meter','')} {ed.get('highlights','')}".lower()

    if yr >= 2010:
        modernity = 92
    elif yr >= 1990:
        modernity = 82
    elif yr >= 1960:
        modernity = 68
    elif yr >= 1920:
        modernity = 52
    elif yr >= 1850:
        modernity = 32
    elif yr >= 1700:
        modernity = 22
    else:
        modernity = 15

    if re.search(r"modern|contemporary|colloquial|vivid|direct|lucid|fresh|readable|plain english", meta):
        modernity += 10
    if re.search(r"archaic|victorian|biblical|elizabethan|neoclassical|augustan|king james", meta):
        modernity -= 22

    ed_id = ed["id"]
    lines = [s.get("translations", {}).get(ed_id, "") for s in segments if s.get("translations", {}).get(ed_id)]
    joined = " ".join(lines).lower()
    words = re.findall(r"[a-z']+", joined)
    if words:
        arch_pct = (sum(1 for w in words if w in ARCHAIC_WORDS) / len(words)) * 100
        if arch_pct >= 2.0:
            modernity -= min(25, int(arch_pct * 6))

    poeticity = 22 if "prose" in str(ed.get("format") or "").lower() else 84
    if re.search(r"rhymed|couplet|terza rima|alliterative|strict|musical|lyrical", meta):
        poeticity += 10
    if re.search(r"loose|free verse|conversational", meta):
        poeticity -= 10

    fidelity = 62
    if re.search(r"literal|fidelity|faithful|loeb|syntactic|line-for-line|line-by-line|scholarly|close|exact|strict", meta):
        fidelity += 24
    if re.search(r"free|adaptation|paraphrase|imitation|street-smart|bold|reimagining|modernized", meta):
        fidelity -= 20

    concision = 55
    if words and len(all_trans_ids) > 1:
        counts = []
        for tid in all_trans_ids:
            t_words = re.findall(r"[a-z']+", " ".join(s.get("translations", {}).get(tid, "") for s in segments).lower())
            if t_words:
                counts.append(len(t_words))
        if counts:
            avg_len = sum(counts) / len(counts)
            rel_pct = ((len(words) - avg_len) / avg_len) * 100
            concision = int(round(58 - rel_pct * 1.4))

    clamp = lambda v: max(5, min(98, int(round(v))))
    return {
        "year_num": yr,
        "copyright_status": "public_domain" if 0 < yr < 1929 else "excerpt_fair_use",
        "modernity": clamp(modernity),
        "poeticity": clamp(poeticity),
        "fidelity": clamp(fidelity),
        "concision": clamp(concision),
    }


def export_v1_via_node() -> dict:
    """Use Node to read the v1 ES modules cleanly and output JSON."""
    script = r"""
import { CATALOG_MANIFEST } from './js/data/catalogManifest.js';
import { TEXTS } from './js/data/texts.js';
import { AUTHORS } from './js/data/authors.js';
import { TRANSLATORS } from './js/data/translators.js';
const shardById = Object.fromEntries(CATALOG_MANIFEST.map(m => [m.id, m.shard]));
process.stdout.write(JSON.stringify({ texts: TEXTS, authors: AUTHORS, translators: TRANSLATORS, shardById }));
"""
    res = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return json.loads(res.stdout)


def migrate_v1_to_sqlite(db_path: Path = DEFAULT_DB_PATH) -> dict:
    data = export_v1_via_node()
    conn = get_connection(db_path)
    cur = conn.cursor()

    # 1. Authors
    for a in data["authors"]:
        cur.execute(
            """
            INSERT OR REPLACE INTO authors (id, name, original_name, language, era, period, bio, genres_json, icon)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                a["id"],
                a["name"],
                a.get("originalName", ""),
                a.get("language", ""),
                a.get("era", ""),
                a.get("period", ""),
                a.get("bio", ""),
                json_dumps(a.get("genres", [])),
                a.get("image", "🏛️"),
            ),
        )

    # 2. Translators
    translator_by_name = {}
    for tr in data["translators"]:
        cur.execute(
            """
            INSERT OR REPLACE INTO translators (id, slug, name, dates, nationality, century, style, approach, bio, is_curated)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                tr["id"],
                tr["id"],
                tr["name"],
                tr.get("dates", ""),
                tr.get("nationality", ""),
                tr.get("century", ""),
                tr.get("style", ""),
                tr.get("approach", ""),
                tr.get("bio", ""),
                1 if tr.get("isCurated") else 0,
            ),
        )
        translator_by_name[tr["name"].lower()] = tr["id"]

    # 3. Works, Editions, Sections, Units, Alignment Links, Phrase Alignments, Cruxes
    total_units = 0
    total_links = 0
    total_phrases = 0

    for text in data["texts"]:
        work_id = text["id"]
        bcp47, text_dir = language_meta(text.get("language", ""))
        shard = data["shardById"].get(work_id, "greek")

        cur.execute(
            """
            INSERT OR REPLACE INTO works
            (id, slug, cts_urn, title, original_title, author_id, language, bcp47, dir,
             date_display, year_sort, format, genre, description, passage_ref, shard, has_full_text)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
            """,
            (
                work_id,
                work_id,
                f"urn:convivium:{shard}:{work_id}",
                text["title"],
                text.get("originalTitle", text["title"]),
                text["authorId"],
                text.get("language", ""),
                bcp47,
                text_dir,
                text.get("date", ""),
                parse_year_sort(text.get("date", "")),
                text.get("format", "Verse"),
                text.get("genre", ""),
                text.get("description", ""),
                text.get("passageRef", ""),
                shard,
            ),
        )

        # Clean existing child rows for idempotent re-migration
        for tbl in ("phrase_alignments", "alignment_links", "translation_units", "source_units", "sections", "cruxes"):
            cur.execute(f"DELETE FROM {tbl} WHERE work_id = ?", (work_id,))

        segments = text.get("segments", [])
        trans_eds = [e for e in text.get("sourceEditions", []) if e.get("type") == "translation"]
        trans_ids = [e["id"] for e in trans_eds]

        edition_db_id_by_key: dict[str, str] = {}
        for ed in text.get("sourceEditions", []):
            ed_db_id = f"{work_id}__{ed['id']}"
            edition_db_id_by_key[ed["id"]] = ed_db_id
            prof = profile_edition(ed, segments, trans_ids)
            clean_name = re.sub(r"\s*\([^)]*\)", "", ed.get("name", "")).strip().lower()
            tr_id = ed.get("translatorId") or translator_by_name.get(clean_name)

            ed_type = "source" if str(ed.get("type", "")).lower() in ("source", "original") else "translation"
            cur.execute(
                """
                INSERT OR REPLACE INTO editions
                (id, work_id, edition_key, translator_id, type, name, year, year_num, format, meter,
                 highlights, isbn, copyright_status, source_url, modernity, poeticity, fidelity, concision)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?)
                """,
                (
                    ed_db_id,
                    work_id,
                    ed["id"],
                    tr_id,
                    ed_type,
                    ed.get("name", ed["id"]),
                    str(ed.get("year", "")),
                    prof["year_num"],
                    ed.get("format", "Verse"),
                    ed.get("meter", ""),
                    ed.get("highlights", ""),
                    ed.get("isbn", ""),
                    "public_domain" if ed_type == "source" else prof["copyright_status"],
                    prof["modernity"],
                    prof["poeticity"],
                    prof["fidelity"],
                    prof["concision"],
                ),
            )

        # Sections
        raw_sections = text.get("sections") or [
            {"id": "main", "title": text.get("passageRef") or "Selected Passage", "segmentRefs": [s["ref"] for s in segments]}
        ]
        seg_by_ref = {s["ref"]: s for s in segments}
        source_unit_id_by_ref: dict[str, str] = {}

        for sec_idx, sec in enumerate(raw_sections):
            sec_id = f"{work_id}::{sec['id']}"
            cur.execute(
                "INSERT OR REPLACE INTO sections (id, work_id, slug, title, order_index) VALUES (?, ?, ?, ?, ?)",
                (sec_id, work_id, sec["id"], sec["title"], sec_idx),
            )

            sec_segs = [seg_by_ref[r] for r in sec.get("segmentRefs", []) if r in seg_by_ref]
            if not sec_segs and sec_idx == 0:
                sec_segs = segments

            pivot_lines: list[str] = []
            sec_source_ids: list[str] = []

            for u_idx, seg in enumerate(sec_segs):
                su_id = f"{sec_id}::s{u_idx}"
                source_unit_id_by_ref[seg["ref"]] = su_id
                sec_source_ids.append(su_id)
                pivot_lines.append(seg.get("literal") or seg.get("source", ""))

                cur.execute(
                    """
                    INSERT OR REPLACE INTO source_units
                    (id, work_id, section_id, urn, ref, line_num, text, literal_gloss, scansion, notes, vocab_json, variants_json, order_index)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        su_id,
                        work_id,
                        sec_id,
                        f"urn:convivium:{shard}:{work_id}:{seg['ref']}",
                        str(seg["ref"]),
                        int(seg.get("lineNum") or (u_idx + 1)),
                        seg.get("source", ""),
                        seg.get("literal", ""),
                        seg.get("scansion", ""),
                        seg.get("notes", ""),
                        json_dumps(seg.get("vocab", [])),
                        json_dumps(seg.get("variants", [])),
                        u_idx,
                    ),
                )
                total_units += 1

            # Translation units + exact 1:1 links + phrase alignments
            for ed in trans_eds:
                ed_key = ed["id"]
                ed_db_id = edition_db_id_by_key[ed_key]
                t_lines: list[str] = []
                spans: list[AlignmentSpan] = []

                for u_idx, seg in enumerate(sec_segs):
                    t_txt = (seg.get("translations") or {}).get(ed_key, "")
                    if not t_txt:
                        continue
                    t_idx = len(t_lines)
                    t_lines.append(t_txt)
                    tu_id = f"{sec_id}::{ed_key}::t{t_idx}"
                    cur.execute(
                        """
                        INSERT OR REPLACE INTO translation_units (id, work_id, edition_id, section_id, ref, unit_index, text)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (tu_id, work_id, ed_db_id, sec_id, str(seg["ref"]), t_idx, t_txt),
                    )
                    cur.execute(
                        """
                        INSERT INTO alignment_links
                        (work_id, section_id, edition_id, source_start_idx, source_end_idx, trans_start_idx, trans_end_idx, confidence, method)
                        VALUES (?, ?, ?, ?, ?, ?, ?, 1.0, 'exact')
                        """,
                        (work_id, sec_id, ed_db_id, u_idx, u_idx, t_idx, t_idx),
                    )
                    spans.append(AlignmentSpan(source_start=u_idx, source_end=u_idx, trans_start=t_idx, trans_end=t_idx, confidence=1.0, method="exact"))
                    total_links += 1

                # Extract phrase-level correspondences against literal pivot
                if t_lines and pivot_lines:
                    for pm in extract_phrase_alignments(pivot_lines, t_lines, spans):
                        if pm.source_unit_idx < len(sec_source_ids):
                            cur.execute(
                                """
                                INSERT INTO phrase_alignments (work_id, section_id, source_unit_id, source_phrase, edition_id, target_phrase)
                                VALUES (?, ?, ?, ?, ?, ?)
                                """,
                                (work_id, sec_id, sec_source_ids[pm.source_unit_idx], pm.source_phrase, ed_db_id, pm.target_phrase),
                            )
                            total_phrases += 1

        # Curated or auto-generated Famous Crux
        if work_id in CURATED_CRUXES:
            c_ref, c_slug, c_title, c_exp = CURATED_CRUXES[work_id]
            su_id = source_unit_id_by_ref.get(c_ref) or (next(iter(source_unit_id_by_ref.values())) if source_unit_id_by_ref else None)
            if su_id:
                cur.execute(
                    "INSERT OR REPLACE INTO cruxes (id, work_id, source_unit_id, slug, title, explainer) VALUES (?, ?, ?, ?, ?, ?)",
                    (f"{work_id}::{c_slug}", work_id, su_id, c_slug, c_title, c_exp),
                )
        elif source_unit_id_by_ref:
            first_ref, first_su = next(iter(source_unit_id_by_ref.items()))
            cur.execute(
                "INSERT OR REPLACE INTO cruxes (id, work_id, source_unit_id, slug, title, explainer) VALUES (?, ?, ?, ?, ?, ?)",
                (
                    f"{work_id}::opening",
                    work_id,
                    first_su,
                    "opening",
                    f"Opening Voice ({first_ref})",
                    f"Compare how each translator establishes the rhythm, register, and readability of {text['title']} from its opening passage.",
                ),
            )

    conn.commit()
    conn.close()
    return {
        "works": len(data["texts"]),
        "authors": len(data["authors"]),
        "translators": len(data["translators"]),
        "source_units": total_units,
        "alignment_links": total_links,
        "phrase_alignments": total_phrases,
    }
