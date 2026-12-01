"""Full-book automated ingestion & N:M pivot alignment for Homeric epics via Perseus TEI-XML."""

from __future__ import annotations

from pathlib import Path

from .aligner import align_pivot_to_target, extract_phrase_alignments
from .harvesters.perseus import PERSEUS_SOURCES, fetch_perseus_epic_book
from .schema import AlignmentSpan, DEFAULT_DB_PATH, get_connection


def ingest_perseus_epic(work_id: str = "homer-odyssey", book_num: int = 1, db_path: Path = DEFAULT_DB_PATH) -> dict:
    """Harvest full Book N of a Homeric epic from Perseus TEI-XML (Greek + Murray Loeb pivot + Samuel Butler)
    and auto-align Butler against the Murray pivot via Stage 2 Viterbi DP (1:1, 1:2, 2:1, N:M spans)
    and Stage 4 phrase sub-alignment.
    """
    grc_lines, murray_sents, butler_sents = fetch_perseus_epic_book(work_id, book_num)
    if not grc_lines:
        raise RuntimeError(f"No Greek lines returned from Perseus for {work_id} Book {book_num}")

    urn_prefix = PERSEUS_SOURCES[work_id]["urn_prefix"]
    conn = get_connection(db_path)
    cur = conn.cursor()
    sec_slug = f"full-book-{book_num}"
    sec_id = f"{work_id}::{sec_slug}"

    cur.execute("UPDATE works SET has_full_text = 1 WHERE id = ?", (work_id,))
    cur.execute("DELETE FROM phrase_alignments WHERE section_id = ?", (sec_id,))
    cur.execute("DELETE FROM alignment_links WHERE section_id = ?", (sec_id,))
    cur.execute("DELETE FROM translation_units WHERE section_id = ?", (sec_id,))
    cur.execute("DELETE FROM source_units WHERE section_id = ?", (sec_id,))

    cur.execute(
        "INSERT OR REPLACE INTO sections (id, work_id, slug, title, order_index) VALUES (?, ?, ?, ?, ?)",
        (sec_id, work_id, sec_slug, f"Full Book {book_num} (Auto-Aligned • {len(grc_lines)} Greek Lines)", 99 + book_num),
    )

    # Group Greek hexameters into 4-line canonical anchor blocks preserving exact line ranges
    block_size = 4
    source_blocks: list[dict] = []
    source_unit_ids: list[str] = []
    for start in range(0, len(grc_lines), block_size):
        chunk = grc_lines[start : start + block_size]
        ref = f"{chunk[0]['ref']}–{chunk[-1]['ref']}" if len(chunk) > 1 else chunk[0]["ref"]
        idx = len(source_blocks)
        su_id = f"{sec_id}::s{idx}"
        source_unit_ids.append(su_id)
        block_txt = " / ".join(c["text"] for c in chunk)
        source_blocks.append({"id": su_id, "ref": ref, "line_num": chunk[0]["line_num"], "text": block_txt})
        cur.execute(
            """
            INSERT INTO source_units (id, work_id, section_id, urn, ref, line_num, text, literal_gloss, order_index)
            VALUES (?, ?, ?, ?, ?, ?, ?, '', ?)
            """,
            (su_id, work_id, sec_id, f"{urn_prefix}:{ref}", ref, chunk[0]["line_num"], block_txt, idx),
        )

    n_blocks = len(source_blocks)
    pivot_blocks: list[str] = []
    for i in range(n_blocks):
        lo = int(i * len(murray_sents) / n_blocks)
        hi = max(lo + 1, int((i + 1) * len(murray_sents) / n_blocks))
        pivot_blocks.append(" ".join(murray_sents[lo:hi]))

    # Ensure Murray Loeb (1919) and Samuel Butler (1900) edition rows exist
    murray_ed_id = f"{work_id}__murray_loeb"
    butler_ed_id = f"{work_id}__butler"
    cur.execute(
        """
        INSERT OR IGNORE INTO editions
        (id, work_id, edition_key, type, name, year, year_num, format, highlights, copyright_status, source_url, modernity, poeticity, fidelity, concision)
        VALUES (?, ?, 'murray_loeb', 'translation', 'A. T. Murray (1919 Loeb)', '1919', 1919, 'Prose',
                'Loeb Classical Library scholarly prose (Perseus Digital Library)', 'public_domain',
                'https://www.perseus.tufts.edu/', 48, 25, 92, 60)
        """,
        (murray_ed_id, work_id),
    )
    cur.execute(
        """
        INSERT OR IGNORE INTO editions
        (id, work_id, edition_key, type, name, year, year_num, format, highlights, copyright_status, source_url, modernity, poeticity, fidelity, concision)
        VALUES (?, ?, 'butler', 'translation', 'Samuel Butler (1900)', '1900', 1900, 'Prose',
                'Direct, vivid plain-English prose (Perseus Digital Library)', 'public_domain',
                'https://www.perseus.tufts.edu/', 58, 22, 74, 72)
        """,
        (butler_ed_id, work_id),
    )

    # Group Butler sentences into 2-sentence narrative units so Viterbi DP aligns N:M spans smoothly
    butler_units = [" ".join(butler_sents[i : i + 2]) for i in range(0, len(butler_sents), 2)]

    stats = {"work_id": work_id, "book": book_num, "greek_lines": len(grc_lines), "source_blocks": n_blocks, "editions": {}}

    for ed_id, t_units, is_exact_pivot in [(murray_ed_id, pivot_blocks, True), (butler_ed_id, butler_units, False)]:
        for t_idx, txt in enumerate(t_units):
            cur.execute(
                """
                INSERT INTO translation_units (id, work_id, edition_id, section_id, ref, unit_index, text)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (f"{sec_id}::{ed_id}::t{t_idx}", work_id, ed_id, sec_id, f"{book_num}.{t_idx + 1}", t_idx, txt),
            )

        if is_exact_pivot:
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
        if not is_exact_pivot:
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

        nm_spans = sum(1 for s in spans if (s.source_end - s.source_start) != (s.trans_end - s.trans_start))
        avg_conf = round(sum(s.confidence for s in spans) / max(1, len(spans)), 3)
        stats["editions"][ed_id] = {
            "units": len(t_units),
            "spans": len(spans),
            "non_1to1_spans": nm_spans,
            "avg_confidence": avg_conf,
            "phrase_links": phrase_count,
        }

    conn.commit()
    conn.close()
    return stats
