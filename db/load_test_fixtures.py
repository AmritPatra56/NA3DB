#!/usr/bin/env python3
"""Loads the made-up NApair test entries (db/fixtures/napair) into the TEST database,
with the real loaders: load_cif for the structures, load_napair_curated for the
curated set, load_napair for the pairs.

Usage (deploy/check.sh does both around the pair tests):
    python3 db/load_test_fixtures.py --env ../interface/.env.test
    python3 db/load_test_fixtures.py --env ../interface/.env.test --remove

They stay only while the pair tests run: the other tests expect the 120 seed entries.

ZZP1  RNA, X-ray: two annotations on one pair, a not_applicable score, a pair with a
      symmetry mate, a pseudouridine, an insertion code, an unpaired nucleotide.
ZZP2  DNA, NMR, two models with different pairs.
ZZP3  NApair found no pairs (overall row only, like 470D).
Running it again reloads them and changes nothing.
"""

import argparse
import logging
import os
import sys
from pathlib import Path

import psycopg

import load_cif as lc
import load_napair as ln
import load_napair_curated as lnc

log = logging.getLogger("napair")
HERE = Path(__file__).resolve().parent
FIXTURES = HERE / "fixtures" / "napair"


def fixture_ids() -> list[str]:
    return sorted(f.stem.upper() for f in FIXTURES.glob("zz*.cif") if "_napair" not in f.name)


def remove(conn) -> None:
    """Takes the fixtures out again; their pairs go with the entries (ON DELETE CASCADE)."""
    with conn.cursor() as cur:
        cur.execute("DELETE FROM entry WHERE id = ANY(%s)", (fixture_ids(),))
        cur.execute("DELETE FROM ndb_base_pair_list_curated")


def main() -> int:
    p = argparse.ArgumentParser(description="Load the NApair test entries into the test database")
    p.add_argument("--env", default=str(HERE.parents[1] / "interface" / ".env.test"))
    p.add_argument("--remove", action="store_true", help="take the test entries out again")
    args = p.parse_args()
    ln.load_env_file(args.env)
    if not os.environ.get("DB_NAME", "").endswith("_test"):
        log.error("Refused: DB_NAME is %r, not a test database", os.environ.get("DB_NAME"))
        return 1

    if args.remove:
        with psycopg.connect(ln.db_uri()) as conn:
            remove(conn)
        log.info("removed %s", ", ".join(fixture_ids()))
        return 0

    structures = sorted(f for f in FIXTURES.glob("zz*.cif") if "_napair" not in f.name)
    with psycopg.connect(ln.db_uri()) as conn:
        for f in structures:
            if not lc.load_one(conn, str(f), f.stem.upper(), reload=True):
                log.error("%s did not load", f.name)
                return 1
        data = ln.parse((FIXTURES / "curated.cif").read_text(), lnc.TABLES)
        lnc.load_curated(conn, data)
        known = ln.table_columns(conn.cursor())
        for f in structures:
            eid = f.stem.upper()
            ln.load_entry(conn, eid, ln.parse((FIXTURES / f"{f.stem}_napair.cif").read_text()), known, reload=True)
            log.info("%s loaded", eid)
    return 0


if __name__ == "__main__":
    sys.exit(main())
