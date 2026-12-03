#!/usr/bin/env python3
"""Loads the NApair curated reference set (ndb-bp-ext-curated.cif, dictionary
ndb-bp-ext.dic) into the two *_curated tables of migration 022.

Usage:
    python3 db/load_napair_curated.py --file /home/amrit/Documents/napair/ndb-bp-ext-curated.cif

Connection: DB_* variables, read from --env (default ../interface/.env).

Rules:
- The set is one file, so it is loaded whole: the old set is removed and the
  new one written in one transaction. A visitor sees the old set or the new
  one, never a mix.
- Every NAPASCO score's nearest_curated_bp must still find its pair. A new set
  that drops a pair some score names is refused and the old set stays.
- After writing, the row counts must equal the file's, or nothing is saved.
- The first load also checks the scores loaded before the set existed
  (VALIDATE CONSTRAINT fk_bpv_nearest_curated).
Running it again with the same file changes nothing.
"""

import argparse
import logging
import sys
from pathlib import Path

import psycopg

import load_napair as ln

log = logging.getLogger("napair")

# Parent first.
TABLES = ["ndb_base_pair_list_curated", "ndb_base_pair_annotation_curated"]
NEAREST_FK = "fk_bpv_nearest_curated"


def table_columns(cur) -> dict:
    cur.execute("""SELECT table_name, array_agg(column_name::text) FROM information_schema.columns
                   WHERE table_name = ANY(%s) GROUP BY table_name""", (TABLES,))
    return {t: set(cols) for t, cols in cur.fetchall()}


def load_curated(conn, data: dict) -> dict:
    """Replaces the curated set with data in one transaction. Returns {table: rows}.

    Raises (and rolls back) on any refused row, unknown column, count mismatch,
    or a score left without its nearest curated pair.
    """
    with conn.transaction():
        cur = conn.cursor()
        known = table_columns(cur)
        # Cascades to the annotations. The scores' key waits for the end of the transaction (DEFERRABLE).
        cur.execute("DELETE FROM ndb_base_pair_list_curated")
        counts = {}
        for t in TABLES:
            rows = data[t]
            counts[t] = len(rows)
            if not rows:
                continue
            cols = list(rows[0])
            unknown = set(cols) - known[t]
            if unknown:
                raise ValueError(f"{t}: columns not in the table: {sorted(unknown)}")
            with cur.copy(f"COPY {t} ({', '.join(cols)}) FROM STDIN") as cp:
                for r in rows:
                    cp.write_row([r[c] for c in cols])
        for t in TABLES:
            n = cur.execute(f"SELECT count(*) FROM {t}").fetchone()[0]
            if n != counts[t]:
                raise ValueError(f"{t}: {n} rows in the database, {counts[t]} in the file")
        # Check the scores' key now, inside this transaction, so a refusal names the cause.
        cur.execute(f"SET CONSTRAINTS {NEAREST_FK} IMMEDIATE")
        valid = cur.execute("SELECT convalidated FROM pg_constraint WHERE conname = %s", (NEAREST_FK,)).fetchone()[0]
        if not valid:
            cur.execute(f"ALTER TABLE ndb_base_pair_validation VALIDATE CONSTRAINT {NEAREST_FK}")
        return counts


def main() -> int:
    p = argparse.ArgumentParser(description="Load the NApair curated reference set")
    p.add_argument("--file", required=True, help="ndb-bp-ext-curated.cif")
    p.add_argument("--env", default=str(Path(__file__).resolve().parents[2] / "interface" / ".env"))
    args = p.parse_args()
    ln.load_env_file(args.env)

    data = ln.parse(Path(args.file).read_text(), TABLES)
    if not data[TABLES[0]]:
        log.error("No curated pairs in %s", args.file)
        return 1
    with psycopg.connect(ln.db_uri()) as conn:
        try:
            counts = load_curated(conn, data)
        except Exception as e:
            log.error("Not loaded, the old set is kept: %s", str(e).splitlines()[0])
            return 1
    for t in TABLES:
        log.info("  %-34s %6d rows", t, counts[t])
    log.info("Loaded; every score's nearest curated pair is present.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
