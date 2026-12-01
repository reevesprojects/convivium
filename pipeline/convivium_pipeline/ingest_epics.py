"""Batch automated ingestion & N:M pivot alignment for Convivium 2.0 (Batches A, B, and C)."""

from __future__ import annotations

from pathlib import Path

from .aligner import align_pivot_to_target, extract_phrase_alignments
from .harvesters.perseus import (
    PERSEUS_SOURCES,
    fetch_perseus_work_xmls,
    parse_perseus_book_lines,
    parse_perseus_prose_sentences,
)
from .harvesters.sefaria import fetch_sefaria_chapter
from .harvesters.wikisource import fetch_wikisource_verse
from .schema import AlignmentSpan, DEFAULT_DB_PATH, get_connection


def _ensure_edition(
    cur,
    work_id: str,
    ed_key: str,
    name: str,
    year: str,
    fmt: str,
    highlights: str,
    source_url: str,
    modernity: int,
    poeticity: int,
    fidelity: int,
    concision: int,
) -> str:
    ed_id = f"{work_id}__{ed_key}"
    yr_num = int(year[:4]) if year[:4].isdigit() else 1900
    cur.execute(
        """
        INSERT OR IGNORE INTO editions
        (id, work_id, edition_key, type, name, year, year_num, format, highlights, copyright_status, source_url,
         modernity, poeticity, fidelity, concision)
        VALUES (?, ?, ?, 'translation', ?, ?, ?, ?, ?, 'public_domain', ?, ?, ?, ?, ?)
        """,
        (ed_id, work_id, ed_key, name, year, yr_num, fmt, highlights, source_url, modernity, poeticity, fidelity, concision),
    )
    return ed_id


def _write_aligned_section(
    cur,
    work_id: str,
    sec_slug: str,
    sec_title: str,
    order_index: int,
    urn_prefix: str,
    source_blocks: list[dict],
    pivot_blocks: list[str],
    translations: list[tuple[str, list[str], bool]],  # (edition_db_id, units, is_exact_pivot)
) -> dict:
    sec_id = f"{work_id}::{sec_slug}"
    cur.execute("DELETE FROM phrase_alignments WHERE section_id = ?", (sec_id,))
    cur.execute("DELETE FROM alignment_links WHERE section_id = ?", (sec_id,))
    cur.execute("DELETE FROM translation_units WHERE section_id = ?", (sec_id,))
    cur.execute("DELETE FROM source_units WHERE section_id = ?", (sec_id,))

    cur.execute(
        "INSERT OR REPLACE INTO sections (id, work_id, slug, title, order_index) VALUES (?, ?, ?, ?, ?)",
        (sec_id, work_id, sec_slug, sec_title, order_index),
    )

    source_unit_ids: list[str] = []
    for idx, blk in enumerate(source_blocks):
        su_id = f"{sec_id}::s{idx}"
        source_unit_ids.append(su_id)
        cur.execute(
            """
            INSERT INTO source_units (id, work_id, section_id, urn, ref, line_num, text, literal_gloss, order_index)
            VALUES (?, ?, ?, ?, ?, ?, ?, '', ?)
            """,
            (su_id, work_id, sec_id, f"{urn_prefix}:{blk['ref']}", blk["ref"], blk["line_num"], blk["text"], idx),
        )

    n_blocks = len(source_blocks)
    ed_stats = {}

    for ed_id, t_units, is_exact in translations:
        if not t_units:
            continue
        for t_idx, txt in enumerate(t_units):
            cur.execute(
                """
                INSERT INTO translation_units (id, work_id, edition_id, section_id, ref, unit_index, text)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (f"{sec_id}::{ed_id}::t{t_idx}", work_id, ed_id, sec_id, f"{sec_slug}.{t_idx + 1}", t_idx, txt),
            )

        if is_exact:
            spans = [
                AlignmentSpan(source_start=i, source_end=i, trans_start=i, trans_end=i, confidence=1.0, method="exact")
                for i in range(min(n_blocks, len(t_units)))
            ]
        else:
            spans = align_pivot_to_target(pivot_blocks, t_units)

        for sp in spans:
            cur.execute(
                """
                INSERT INTO alignment_links
                (work_id, section_id, edition_id, source_start_idx, source_end_idx, trans_start_idx, trans_end_idx, confidence, method)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (work_id, sec_id, ed_id, sp.source_start, sp.source_end, sp.trans_start, sp.trans_end, sp.confidence, sp.method),
            )

        phrase_count = 0
        if not is_exact:
            for pm in extract_phrase_alignments(pivot_blocks, t_units, spans):
                if pm.source_unit_idx < len(source_unit_ids):
                    cur.execute(
                        """
                        INSERT INTO phrase_alignments (work_id, section_id, source_unit_id, source_phrase, edition_id, target_phrase)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (work_id, sec_id, source_unit_ids[pm.source_unit_idx], pm.source_phrase, ed_id, pm.target_phrase),
                    )
                    phrase_count += 1

        ed_stats[ed_id] = {
            "units": len(t_units),
            "spans": len(spans),
            "non_1to1": sum(1 for s in spans if (s.source_end - s.source_start) != (s.trans_end - s.trans_start)),
            "phrases": phrase_count,
        }

    return ed_stats


def _chunk_source_lines(lines: list[dict], block_size: int = 4) -> list[dict]:
    blocks = []
    for start in range(0, len(lines), block_size):
        chunk = lines[start : start + block_size]
        ref = f"{chunk[0]['ref']}–{chunk[-1]['ref']}" if len(chunk) > 1 else chunk[0]["ref"]
        blocks.append({
            "ref": ref,
            "line_num": chunk[0]["line_num"],
            "text": " / ".join(c["text"] for c in chunk),
        })
    return blocks


def _proportional_pivot(sents: list[str], n_blocks: int) -> list[str]:
    if not sents:
        return [""] * n_blocks
    out = []
    for i in range(n_blocks):
        lo = int(i * len(sents) / n_blocks)
        hi = max(lo + 1, int((i + 1) * len(sents) / n_blocks))
        out.append(" ".join(sents[lo:hi]))
    return out


# ─── BATCH A: All 24 Books of Odyssey & Iliad + Pope Verse ───────────────────
def ingest_homer_batch(books: tuple[int, ...] = tuple(range(1, 25)), db_path: Path = DEFAULT_DB_PATH) -> dict:
    conn = get_connection(db_path)
    cur = conn.cursor()
    summary = {}

    for work_id, ws_key in [("homer-odyssey", "odyssey_pope"), ("homer-iliad", "iliad_pope")]:
        cfg = PERSEUS_SOURCES[work_id]
        src_xml, piv_xml, sec_xml = fetch_perseus_work_xmls(work_id)
        cur.execute("UPDATE works SET has_full_text = 1 WHERE id = ?", (work_id,))

        murray_id = _ensure_edition(
            cur, work_id, cfg["pivot_id"], cfg["pivot_name"], cfg["pivot_year"], "Prose",
            "Loeb Classical Library close scholarly prose (Perseus Digital Library)",
            "https://www.perseus.tufts.edu/", 48, 25, 92, 60,
        )
        butler_id = _ensure_edition(
            cur, work_id, cfg["second_id"], cfg["second_name"], cfg["second_year"], "Prose",
            "Direct, vivid plain-English prose (Perseus Digital Library)",
            "https://www.perseus.tufts.edu/", 58, 22, 74, 72,
        )
        pope_id = _ensure_edition(
            cur, work_id, "pope", f"Alexander Pope ({'1725' if work_id == 'homer-odyssey' else '1715'})",
            "1725" if work_id == "homer-odyssey" else "1715", "Verse (Heroic Couplets)",
            "Neoclassical Augustan heroic couplets (Wikisource)",
            "https://en.wikisource.org/", 22, 92, 42, 40,
        )

        total_lines = 0
        books_done = 0
        for b in books:
            grc_lines = parse_perseus_book_lines(src_xml, b)
            if not grc_lines:
                continue
            murray_sents = parse_perseus_prose_sentences(piv_xml, b)
            butler_sents = parse_perseus_prose_sentences(sec_xml, b) if sec_xml else []
            pope_lines = fetch_wikisource_verse(ws_key, b)

            src_blocks = _chunk_source_lines(grc_lines, 4)
            pivot_blocks = _proportional_pivot(murray_sents, len(src_blocks))
            butler_units = [" ".join(butler_sents[i : i + 2]) for i in range(0, len(butler_sents), 2)]
            pope_units = [" / ".join(pope_lines[i : i + 4]) for i in range(0, len(pope_lines), 4)]

            _write_aligned_section(
                cur,
                work_id,
                f"full-book-{b}",
                f"Full Book {b} (Auto-Aligned • {len(grc_lines)} Lines)",
                99 + b,
                cfg["urn_prefix"],
                src_blocks,
                pivot_blocks,
                [(murray_id, pivot_blocks, True), (butler_id, butler_units, False), (pope_id, pope_units, False)],
            )
            total_lines += len(grc_lines)
            books_done += 1

        summary[work_id] = {"books": books_done, "greek_lines": total_lines}

    conn.commit()
    conn.close()
    return summary


# ─── BATCH B: Virgil's Aeneid (1–4), Sophocles' Oedipus Rex, Dante's Inferno (1–5) ──
def ingest_classics_batch(db_path: Path = DEFAULT_DB_PATH) -> dict:
    conn = get_connection(db_path)
    cur = conn.cursor()
    summary = {}

    # 1. Virgil's Aeneid (Books 1–4): Perseus Latin + Williams Verse + Dryden Couplets (Wikisource)
    aen_cfg = PERSEUS_SOURCES["virgil-aeneid"]
    aen_lat, aen_wil, _ = fetch_perseus_work_xmls("virgil-aeneid")
    cur.execute("UPDATE works SET has_full_text = 1 WHERE id = 'virgil-aeneid'")
    williams_id = _ensure_edition(
        cur, "virgil-aeneid", "williams", "Theodore C. Williams (1910)", "1910", "Verse",
        "Blank-verse translation (Perseus Digital Library)", "https://www.perseus.tufts.edu/", 42, 82, 76, 58,
    )
    dryden_id = _ensure_edition(
        cur, "virgil-aeneid", "dryden", "John Dryden (1697)", "1697", "Verse (Heroic Couplets)",
        "Restoration heroic couplets (Wikisource)", "https://en.wikisource.org/", 22, 92, 46, 42,
    )
    aen_lines_total = 0
    for b in range(1, 5):
        lat_lines = parse_perseus_book_lines(aen_lat, b)
        wil_lines = parse_perseus_book_lines(aen_wil, b)
        dry_lines = fetch_wikisource_verse("aeneid_dryden", b)
        if not lat_lines:
            continue
        src_blocks = _chunk_source_lines(lat_lines, 4)
        wil_texts = [x["text"] for x in wil_lines]
        wil_blocks = _proportional_pivot(wil_texts, len(src_blocks))
        dry_units = [" / ".join(dry_lines[i : i + 5]) for i in range(0, len(dry_lines), 5)]
        _write_aligned_section(
            cur,
            "virgil-aeneid",
            f"full-book-{b}",
            f"Full Book {b} (Auto-Aligned • {len(lat_lines)} Lines)",
            99 + b,
            aen_cfg["urn_prefix"],
            src_blocks,
            wil_blocks,
            [(williams_id, wil_blocks, True), (dryden_id, dry_units, False)],
        )
        aen_lines_total += len(lat_lines)
    summary["virgil-aeneid"] = {"books": 4, "latin_lines": aen_lines_total}

    # 2. Sophocles' Oedipus Rex (Complete Play): Perseus Greek + Jebb Prose
    oed_cfg = PERSEUS_SOURCES["sophocles-oedipus"]
    oed_grc, oed_jebb, _ = fetch_perseus_work_xmls("sophocles-oedipus")
    cur.execute("UPDATE works SET has_full_text = 1 WHERE id = 'sophocles-oedipus'")
    grc_lines = parse_perseus_book_lines(oed_grc, None)
    jebb_sents = parse_perseus_prose_sentences(oed_jebb, None)
    jebb_id = _ensure_edition(
        cur, "sophocles-oedipus", "jebb", "Sir Richard Jebb (1887)", "1887", "Prose",
        "Classic Cambridge scholarly prose (Perseus Digital Library)", "https://www.perseus.tufts.edu/", 38, 35, 92, 62,
    )
    if grc_lines:
        # Split into 5 balanced dramatic episodes (~300 lines each)
        ep_size = max(1, (len(grc_lines) + 4) // 5)
        for ep in range(5):
            chunk = grc_lines[ep * ep_size : (ep + 1) * ep_size]
            if not chunk:
                continue
            src_blocks = _chunk_source_lines(chunk, 4)
            lo_s = int(ep * len(jebb_sents) / 5)
            hi_s = int((ep + 1) * len(jebb_sents) / 5)
            piv = _proportional_pivot(jebb_sents[lo_s:hi_s], len(src_blocks))
            _write_aligned_section(
                cur,
                "sophocles-oedipus",
                f"episode-{ep + 1}",
                f"Complete Play — Part {ep + 1} (Lines {chunk[0]['line_num']}–{chunk[-1]['line_num']})",
                99 + ep,
                oed_cfg["urn_prefix"],
                src_blocks,
                piv,
                [(jebb_id, piv, True)],
            )
    summary["sophocles-oedipus"] = {"greek_lines": len(grc_lines)}

    # 3. Dante's Inferno (Cantos 1–5): Longfellow Tercets from Wikisource
    cur.execute("UPDATE works SET has_full_text = 1 WHERE id = 'dante-inferno'")
    longfellow_id = _ensure_edition(
        cur, "dante-inferno", "longfellow", "Henry Wadsworth Longfellow (1867)", "1867", "Verse (Blank Tercets)",
        "Unrhymed line-by-line blank verse tercets (Wikisource)", "https://en.wikisource.org/", 35, 84, 88, 65,
    )
    inf_lines_total = 0
    for canto in range(1, 6):
        lines = fetch_wikisource_verse("inferno_longfellow", canto)
        if not lines:
            continue
        tercets = [" / ".join(lines[i : i + 3]) for i in range(0, len(lines), 3)]
        src_blocks = [
            {"ref": f"{canto}.{i * 3 + 1}–{min(len(lines), i * 3 + 3)}", "line_num": i * 3 + 1, "text": f"Inferno Canto {canto}, lines {i * 3 + 1}–{min(len(lines), i * 3 + 3)}"}
            for i in range(len(tercets))
        ]
        _write_aligned_section(
            cur,
            "dante-inferno",
            f"full-canto-{canto}",
            f"Full Canto {canto} — Longfellow ({len(lines)} Lines)",
            99 + canto,
            "urn:convivium:dante:inferno",
            src_blocks,
            tercets,
            [(longfellow_id, tercets, True)],
        )
        inf_lines_total += len(lines)
    summary["dante-inferno"] = {"cantos": 5, "lines": inf_lines_total}

    conn.commit()
    conn.close()
    return summary


# ─── BATCH C: Sefaria API (Genesis, Job, Psalms) ─────────────────────────────
def ingest_sefaria_batch(db_path: Path = DEFAULT_DB_PATH) -> dict:
    conn = get_connection(db_path)
    cur = conn.cursor()

    targets = [
        ("bible-genesis", [("Genesis.1", "Genesis Chapter 1 (Full)"), ("Genesis.2", "Genesis Chapter 2 (Full)"), ("Genesis.3", "Genesis Chapter 3 (Full)")]),
        ("bible-job", [("Job.1", "Job Chapter 1 (Full)"), ("Job.3", "Job Chapter 3 (Full)"), ("Job.38", "Job Chapter 38 — The Whirlwind (Full)")]),
        ("bible-psalms", [("Psalms.1", "Psalm 1 (Full)"), ("Psalms.23", "Psalm 23 (Full)"), ("Psalms.137", "Psalm 137 (Full)")]),
    ]

    # Ensure Book of Psalms exists in works if not already present from v1
    cur.execute(
        """
        INSERT OR IGNORE INTO works
        (id, slug, cts_urn, title, original_title, author_id, language, bcp47, dir,
         date_display, year_sort, format, genre, description, passage_ref, shard, has_full_text)
        VALUES ('bible-psalms', 'bible-psalms', 'urn:convivium:sefaria:psalms', 'Book of Psalms (Tehillim)', 'תְּהִלִּים',
                'hebrew-bible', 'Biblical Hebrew', 'he', 'rtl', 'c. 1000–400 BCE', -700, 'Verse (Parallelism)',
                'Sacred Lyric Poetry', 'The lyrical heart of the Hebrew Bible: prayers of lament, thanksgiving, and trust in parallel verse.',
                'Psalms 1, 23 & 137', 'nearEastern', 1)
        """
    )

    summary = {}
    for work_id, chapters in targets:
        cur.execute("UPDATE works SET has_full_text = 1 WHERE id = ?", (work_id,))
        jps_id = _ensure_edition(
            cur, work_id, "jps_1917", "JPS Tanakh (1917)", "1917", "Prose",
            "Classic Jewish Publication Society 1917 translation (Sefaria)", "https://www.sefaria.org/", 42, 50, 86, 65,
        )
        sef_id = _ensure_edition(
            cur, work_id, "sefaria_modern", "The Contemporary Torah / Sefaria", "2006", "Prose",
            "Modern scholarly Jewish translation (Sefaria Open Library)", "https://www.sefaria.org/", 85, 52, 84, 70,
        )

        total_verses = 0
        for idx, (ref_name, title) in enumerate(chapters):
            jps = fetch_sefaria_chapter(ref_name, eng_version="The Holy Scriptures: A New Translation (JPS 1917)")
            mod = fetch_sefaria_chapter(ref_name)
            n = min(len(jps["he"]), len(jps["en"]))
            if n == 0:
                continue

            chap_num = ref_name.split(".")[-1]
            src_blocks = [
                {"ref": f"{chap_num}:{v + 1}", "line_num": v + 1, "text": jps["he"][v]}
                for v in range(n)
            ]
            jps_verses = jps["en"][:n]
            mod_verses = mod["en"][:n] if len(mod["en"]) >= n else jps_verses

            _write_aligned_section(
                cur,
                work_id,
                f"full-{ref_name.lower().replace('.', '-')}",
                f"{title} • {n} Verses",
                99 + idx,
                f"urn:convivium:sefaria:{ref_name.lower()}",
                src_blocks,
                jps_verses,
                [(jps_id, jps_verses, True), (sef_id, mod_verses, True)],
            )
            total_verses += n

        summary[work_id] = {"chapters": len(chapters), "verses": total_verses}

    conn.commit()
    conn.close()
    return summary
