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
fr3d.csv gives FR3D's pairs: ZZP1 shares two with NApair, calls A4-PSU5 tSS (NApair tWW)
and misses G6-C3; ZZP3 has an FR3D pair and no NApair one; ZZP2 has none.
Running it again reloads them and changes nothing.
"""

import argparse
import csv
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
FR3D_LIST = ["base_pair_id", "entry_id", "pdb_model_number", "asym_id_1", "entity_id_1", "seq_id_1", "comp_id_1",
             "struct_oper_id_1", "auth_asym_id_1", "auth_seq_id_1", "asym_id_2", "entity_id_2", "seq_id_2",
             "comp_id_2", "struct_oper_id_2", "auth_asym_id_2", "auth_seq_id_2"]


def fixture_ids() -> list[str]:
    return sorted(f.stem.upper() for f in FIXTURES.glob("zz*.cif") if "_napair" not in f.name)


def load_fr3d(conn) -> None:
    with open(FIXTURES / "fr3d.csv", newline="") as f:
        rows = list(csv.DictReader(f))
    with conn.cursor() as cur:
        cur.execute("DELETE FROM fr3d_base_pair_list WHERE entry_id = ANY(%s)", (fixture_ids(),))
        for r in rows:
            r["pdb_model_number"] = r.pop("model")
            cur.execute(f"INSERT INTO fr3d_base_pair_list ({', '.join(FR3D_LIST)}) "
                        f"VALUES ({', '.join(['%s'] * len(FR3D_LIST))})", [r[c] for c in FR3D_LIST])
            cur.execute("INSERT INTO fr3d_base_pair_annotation (base_pair_id, entry_id, lw_family) VALUES (%s, %s, %s)",
                        (r["base_pair_id"], r["entry_id"], r["lw_family"]))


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
        load_fr3d(conn)
    return 0


if __name__ == "__main__":
    sys.exit(main())
