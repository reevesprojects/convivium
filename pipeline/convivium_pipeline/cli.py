"""Unified CLI for Convivium 2.0 ingestion and alignment pipeline."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .ingest_epics import ingest_perseus_epic
from .migrate_v1 import migrate_v1_to_sqlite
from .schema import DEFAULT_DB_PATH


def main() -> None:
    parser = argparse.ArgumentParser(description="Convivium 2.0 Corpus & Alignment Pipeline")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB_PATH, help="Path to SQLite database")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("migrate-v1", help="Migrate all 86 works from Convivium v1 JS modules into SQLite")

    ep = sub.add_parser("ingest-epic", help="Harvest & auto-align a full Homeric book from Perseus TEI-XML")
    ep.add_argument("--work", choices=["homer-odyssey", "homer-iliad"], default="homer-odyssey")
    ep.add_argument("--book", type=int, default=1)

    args = parser.parse_args()
    if args.command == "migrate-v1":
        print(json.dumps(migrate_v1_to_sqlite(args.db), indent=2))
    elif args.command == "ingest-epic":
        print(json.dumps(ingest_perseus_epic(args.work, args.book, args.db), indent=2))


if __name__ == "__main__":
    main()
