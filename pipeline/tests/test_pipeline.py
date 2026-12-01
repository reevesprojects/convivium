"""Automated tests for Convivium 2.0 alignment engine, harvesters, and v1 migration."""

from pathlib import Path
from convivium_pipeline.aligner import align_pivot_to_target, extract_phrase_alignments
from convivium_pipeline.harvesters.perseus import parse_perseus_book_lines
from convivium_pipeline.harvesters.standard_ebooks import parse_standard_ebooks_xhtml
from convivium_pipeline.migrate_v1 import migrate_v1_to_sqlite
from convivium_pipeline.schema import get_connection


def test_viterbi_aligner_handles_1_to_2_and_2_to_1_spans():
    pivot = [
        "Tell me, Muse, of the man of many ways who wandered far after sacking Troy.",
        "He saw the cities of many men and learned their minds.",
        "Many sorrows he suffered at sea trying to save his life and his companions.",
        "Yet he could not save his comrades, for they perished by their own recklessness.",
    ]
    # Simulate an expanded verse translation (6 lines for 4 pivot units)
    target = [
        "Speak, Muse, of that resourceful hero who roamed far and wide",
        "after he sacked the sacred citadel of Troy.",
        "He visited the cities of many peoples and came to know their minds.",
        "On the deep sea he endured bitter grief and suffering in his heart,",
        "striving to win his own life and bring his companions safely home.",
        "Yet he could not save his reckless comrades, who perished by their own folly.",
    ]

    spans = align_pivot_to_target(pivot, target)
    assert spans, "Expected non-empty alignment spans"
    # Verify complete monotonic coverage of both source and target
    assert spans[0].source_start == 0
    assert spans[-1].source_end == len(pivot) - 1
    assert spans[0].trans_start == 0
    assert spans[-1].trans_end == len(target) - 1
    # Verify at least one 1:2 expansion was detected
    assert any((s.trans_end - s.trans_start) > (s.source_end - s.source_start) for s in spans)

    phrases = extract_phrase_alignments(pivot, target, spans)
    matched_words = {p.source_phrase.lower() for p in phrases}
    assert "muse" in matched_words or "troy" in matched_words or "cities" in matched_words


def test_perseus_tei_parser():
    sample_xml = b"""<?xml version="1.0" encoding="UTF-8"?>
    <TEI xmlns="http://www.tei-c.org/ns/1.0">
      <text><body>
        <div type="textpart" subtype="book" n="1">
          <l n="1">\xe1\xbc\x8c\xce\xbd\xce\xb4\xcf\x81\xce\xb1 \xce\xbc\xce\xbf\xce\xb9 \xe1\xbc\x94\xce\xbd\xce\xbd\xce\xb5\xcf\x80\xce\xb5, \xce\x9c\xce\xbf\xe1\xbf\xa6\xcf\x83\xce\xb1, \xcf\x80\xce\xbf\xce\xbb\xcf\x8d\xcf\x84\xcf\x81\xce\xbf\xcf\x80\xce\xbf\xce\xbd</l>
          <l n="2">\xcf\x80\xce\xbb\xce\xac\xce\xb3\xcf\x87\xce\xb8\xce\xb7, \xe1\xbc\x90\xcf\x80\xce\xb5\xe1\xbd\xb6 \xce\xa4\xcf\x81\xce\xbf\xce\xaf\xce\xb7\xcf\x82 \xe1\xbc\xb1\xce\xb5\xcf\x81\xe1\xbd\xb8\xce\xbd \xcf\x80\xcf\x84\xce\xbf\xce\xbb\xce\xaf\xce\xb5\xce\xb8\xcf\x81\xce\xbf\xce\xbd \xe1\xbc\x94\xcf\x80\xce\xb5\xcf\x81\xcf\x83\xce\xb5\xce\xbd</l>
        </div>
      </body></text>
    </TEI>"""
    lines = parse_perseus_book_lines(sample_xml, 1)
    assert len(lines) == 2
    assert lines[0]["ref"] == "1.1"
    assert "Μοῦσα" in lines[0]["text"]


def test_standard_ebooks_xhtml_parser():
    xhtml = """<html><body><section>
      <h2>Book I</h2>
      <p>Tell me, O Muse, of that ingenious hero who travelled far and wide. Many cities did he visit, and many were the nations with whose manners and customs he was acquainted.</p>
    </section></body></html>"""
    sents = parse_standard_ebooks_xhtml(xhtml, mode="prose")
    assert len(sents) == 2
    assert sents[0].startswith("Tell me, O Muse")


def test_v1_migration_into_temp_sqlite(tmp_path: Path):
    db_file = tmp_path / "test_convivium.db"
    stats = migrate_v1_to_sqlite(db_file)
    assert stats["works"] == 86
    assert stats["authors"] == 102
    assert stats["source_units"] >= 470
    assert stats["alignment_links"] > 3000

    conn = get_connection(db_file)
    row = conn.execute("SELECT COUNT(*) AS c FROM works WHERE length(language) <= 3").fetchone()
    assert row["c"] == 0
    crux = conn.execute("SELECT title FROM cruxes WHERE work_id = 'homer-odyssey'").fetchone()
    assert crux is not None and "Polytropos" in crux["title"]
    conn.close()


def test_wikisource_verse_parser():
    from convivium_pipeline.harvesters.wikisource import parse_wikisource_verse_html
    html = """<div class="poem">
      <p>The man for wisdom's various arts renown'd,<br/>
      Long exercised in woes, O Muse! resound; 2<br/>
      <span class="pagenum">[1]</span>
      Who, when his arms had wrought the destined fall</p>
    </div>"""
    lines = parse_wikisource_verse_html(html)
    assert len(lines) == 3
    assert lines[1].endswith("resound;")
