"""Canonical SQLite schema and Pydantic models for Convivium 2.0.

Matches web/src/db/schema.ts identically so Python ingestion writes directly
to the same SQLite/LibSQL database consumed by Drizzle ORM in Astro.
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Literal, Optional
from pydantic import BaseModel, Field

DEFAULT_DB_PATH = Path(__file__).resolve().parents[2] / "data" / "convivium.db"

DDL_SQL = """
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS authors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  original_name TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT '',
  era TEXT NOT NULL DEFAULT '',
  period TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  genres_json TEXT NOT NULL DEFAULT '[]',
  icon TEXT NOT NULL DEFAULT '🏛️'
);

CREATE TABLE IF NOT EXISTS works (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  cts_urn TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  original_title TEXT NOT NULL DEFAULT '',
  author_id TEXT NOT NULL,
  language TEXT NOT NULL,
  bcp47 TEXT NOT NULL DEFAULT 'en',
  dir TEXT NOT NULL DEFAULT 'ltr',
  date_display TEXT NOT NULL DEFAULT '',
  year_sort INTEGER NOT NULL DEFAULT 0,
  format TEXT NOT NULL DEFAULT 'Verse',
  genre TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  passage_ref TEXT NOT NULL DEFAULT '',
  shard TEXT NOT NULL DEFAULT 'greek',
  has_full_text INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (author_id) REFERENCES authors(id)
);

CREATE TABLE IF NOT EXISTS translators (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  dates TEXT NOT NULL DEFAULT '',
  nationality TEXT NOT NULL DEFAULT '',
  century TEXT NOT NULL DEFAULT '',
  style TEXT NOT NULL DEFAULT '',
  approach TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  is_curated INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS editions (
  id TEXT PRIMARY KEY,
  work_id TEXT NOT NULL,
  edition_key TEXT NOT NULL,
  translator_id TEXT,
  type TEXT NOT NULL CHECK (type IN ('source', 'translation')),
  name TEXT NOT NULL,
  year TEXT NOT NULL DEFAULT '',
  year_num INTEGER NOT NULL DEFAULT 1970,
  format TEXT NOT NULL DEFAULT 'Verse',
  meter TEXT NOT NULL DEFAULT '',
  highlights TEXT NOT NULL DEFAULT '',
  isbn TEXT NOT NULL DEFAULT '',
  copyright_status TEXT NOT NULL DEFAULT 'excerpt_fair_use'
    CHECK (copyright_status IN ('public_domain', 'excerpt_fair_use')),
  source_url TEXT NOT NULL DEFAULT '',
  modernity INTEGER NOT NULL DEFAULT 50,
  poeticity INTEGER NOT NULL DEFAULT 50,
  fidelity INTEGER NOT NULL DEFAULT 60,
  concision INTEGER NOT NULL DEFAULT 55,
  UNIQUE (work_id, edition_key),
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sections (
  id TEXT PRIMARY KEY,
  work_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  UNIQUE (work_id, slug),
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS source_units (
  id TEXT PRIMARY KEY,
  work_id TEXT NOT NULL,
  section_id TEXT NOT NULL,
  urn TEXT NOT NULL DEFAULT '',
  ref TEXT NOT NULL,
  line_num INTEGER NOT NULL DEFAULT 1,
  text TEXT NOT NULL,
  literal_gloss TEXT NOT NULL DEFAULT '',
  scansion TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  vocab_json TEXT NOT NULL DEFAULT '[]',
  variants_json TEXT NOT NULL DEFAULT '[]',
  order_index INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS translation_units (
  id TEXT PRIMARY KEY,
  work_id TEXT NOT NULL,
  edition_id TEXT NOT NULL,
  section_id TEXT NOT NULL,
  ref TEXT NOT NULL,
  unit_index INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL,
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  FOREIGN KEY (edition_id) REFERENCES editions(id) ON DELETE CASCADE,
  FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS alignment_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  work_id TEXT NOT NULL,
  section_id TEXT NOT NULL,
  edition_id TEXT NOT NULL,
  source_start_idx INTEGER NOT NULL,
  source_end_idx INTEGER NOT NULL,
  trans_start_idx INTEGER NOT NULL,
  trans_end_idx INTEGER NOT NULL,
  confidence REAL NOT NULL DEFAULT 1.0,
  method TEXT NOT NULL DEFAULT 'exact'
    CHECK (method IN ('exact', 'vecalign', 'llm', 'manual')),
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE CASCADE,
  FOREIGN KEY (edition_id) REFERENCES editions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS phrase_alignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  work_id TEXT NOT NULL,
  section_id TEXT NOT NULL,
  source_unit_id TEXT NOT NULL,
  source_phrase TEXT NOT NULL,
  edition_id TEXT NOT NULL,
  target_phrase TEXT NOT NULL,
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  FOREIGN KEY (source_unit_id) REFERENCES source_units(id) ON DELETE CASCADE,
  FOREIGN KEY (edition_id) REFERENCES editions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cruxes (
  id TEXT PRIMARY KEY,
  work_id TEXT NOT NULL,
  source_unit_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  explainer TEXT NOT NULL,
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  FOREIGN KEY (source_unit_id) REFERENCES source_units(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS arena_ratings (
  work_id TEXT NOT NULL,
  edition_id TEXT NOT NULL,
  elo INTEGER NOT NULL DEFAULT 1200,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  matches INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (work_id, edition_id),
  FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE,
  FOREIGN KEY (edition_id) REFERENCES editions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_works_author ON works(author_id);
CREATE INDEX IF NOT EXISTS idx_editions_work ON editions(work_id);
CREATE INDEX IF NOT EXISTS idx_sections_work ON sections(work_id, order_index);
CREATE INDEX IF NOT EXISTS idx_source_units_sec ON source_units(section_id, order_index);
CREATE INDEX IF NOT EXISTS idx_trans_units_ed_sec ON translation_units(edition_id, section_id, unit_index);
CREATE INDEX IF NOT EXISTS idx_align_sec_ed ON alignment_links(section_id, edition_id, source_start_idx);
CREATE INDEX IF NOT EXISTS idx_phrase_source ON phrase_alignments(source_unit_id);
"""


def get_connection(db_path: Path = DEFAULT_DB_PATH) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.executescript(DDL_SQL)
    return conn


class AlignmentSpan(BaseModel):
    source_start: int
    source_end: int  # inclusive index within section source_units
    trans_start: int
    trans_end: int   # inclusive index within section translation_units
    confidence: float = Field(ge=0.0, le=1.0)
    method: Literal["exact", "vecalign", "llm", "manual"] = "vecalign"


class PhraseMatch(BaseModel):
    source_unit_idx: int
    source_phrase: str
    target_phrase: str


def json_dumps(obj: object) -> str:
    return json.dumps(obj, ensure_ascii=False)
