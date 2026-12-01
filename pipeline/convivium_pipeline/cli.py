"""Unified CLI for Convivium 2.0 ingestion and alignment pipeline."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .ingest_epics import ingest_classics_batch, ingest_homer_batch, ingest_sefaria_batch
from .migrate_v1 import migrate_v1_to_sqlite
from .schema import DEFAULT_DB_PATH


def main() -> None:
    parser = argparse.ArgumentParser(description="Convivium 2.0 Corpus & Alignment Pipeline")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB_PATH, help="Path to SQLite database")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("migrate-v1", help="Migrate all 86 works from Convivium v1 JS modules into SQLite")
    hb = sub.add_parser("ingest-homer", help="Batch A: Ingest all 24 books of Odyssey & Iliad + Pope")
    hb.add_argument("--books", type=str, default="1-24")

    sub.add_parser("ingest-classics", help="Batch B: Ingest Aeneid (1-4), Oedipus Rex, and Inferno (1-5)")
    sub.add_parser("ingest-sefaria", help="Batch C: Ingest Genesis, Job, and Psalms from Sefaria API")

    args = parser.parse_args()
    if args.command == "migrate-v1":
        print(json.dumps(migrate_v1_to_sqlite(args.db), indent=2))
    elif args.command == "ingest-homer":
        if "-" in args.books:
            lo, hi = args.books.split("-", 1)
            books = tuple(range(int(lo), int(hi) + 1))
        else:
            books = tuple(int(x.strip()) for x in args.books.split(",") if x.strip())
        print(json.dumps(ingest_homer_batch(books, args.db), indent=2))
    elif args.command == "ingest-classics":
        print(json.dumps(ingest_classics_batch(args.db), indent=2))
    elif args.command == "ingest-sefaria":
        print(json.dumps(ingest_sefaria_batch(args.db), indent=2))


if __name__ == "__main__":
    main()
