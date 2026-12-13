#!/usr/bin/env python3
"""Loads NApair files (*_napair.cif, dictionary ndb-bp-ext.dic) into the seven
ndb_base_* tables of migration 020.

Usage:
    python3 db/load_napair.py --dir /home/amrit/Documents/napair/data
    python3 db/load_napair.py --dir <dir> --only 1A4D,5J8B
    python3 db/load_napair.py --dir <dir> --reload

Connection: DB_* variables, read from --env (default ../interface/.env).

Rules:
- One entry is one transaction: a visitor sees all of its pairs or none, and a
  crash leaves nothing half written.
- An entry must already be in NA3DB (loaded_entries), since every pair points to
  its residues. Files for other entries are skipped and listed.
- An entry that already has NApair rows is skipped; --reload replaces them.
- After writing, the row count of every table must equal the file's, or the
  entry is rolled back.
No backup is taken: NApair rows only come from these files, so a bad load is
undone by loading again with --reload.
"""

import argparse
import logging
import os
import re
import sys
import time
from pathlib import Path

import psycopg
from gemmi import cif

logging.basicConfig(level=logging.INFO, format="%(asctime)s  %(message)s", datefmt="%H:%M:%S")
log = logging.getLogger("napair")

# Parents first, so every link finds its row.
TABLES = [
    "ndb_base_pair_provenance",
    "ndb_base_pair_overall",
    "ndb_base_pair_overall_model",
    "ndb_base_pair_list",
    "ndb_base_pair_annotation",
    "ndb_base_pair_validation",
    "ndb_base_unpaired_list",
]


def load_env_file(path: str) -> None:
    """KEY=value lines; a variable already set in the shell wins."""
    p = Path(path)
    if not p.exists():
        return
    for line in p.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())


def db_uri() -> str:
    e = os.environ
    return (f"host={e['DB_HOST']} port={e.get('DB_PORT', '5432')} dbname={e['DB_NAME']} "
            f"user={e['DB_USER']} password={e.get('DB_PASSWORD', '')}")


def entry_id_from(path) -> str:
    """1a4d_napair.cif -> 1A4D."""
    return Path(path).name.split("_")[0].upper()


def column(item: str) -> str:
    """mmCIF item to column name: lower case, l-w_family_num -> lw_family_num."""
    return item.lower().replace("l-w_", "lw_")


def parse(text: str, tables: list = TABLES) -> dict:
    """{table: [row dicts]} for the given categories (default: the seven). '.' and '?' become None.

    The files have no data_ line, which gemmi needs, so one is added.
    """
    if not re.search(r"^data_", text, re.MULTILINE):
        text = "data_napair\n" + text
    return rows(cif.read_string(text)[0], tables)


def rows(block, tables: list = TABLES) -> dict:
    """parse() for a block already read, e.g. a whole {id}_annotated.cif in load_cif.py."""
    out = {}
    for t in tables:
        table = block.find_mmcif_category(f"_{t}.")
        if not table:
            out[t] = []
            continue
        cols = [column(tag[table.prefix_length:]) for tag in table.tags]
        out[t] = [{c: (None if cif.is_null(row[i]) else cif.as_string(row[i])) for i, c in enumerate(cols)}
                  for row in table]
    return out


def table_columns(cur) -> dict:
    cur.execute("""SELECT table_name, array_agg(column_name::text) FROM information_schema.columns
                   WHERE table_name = ANY(%s) GROUP BY table_name""", (TABLES,))
    return {t: set(cols) for t, cols in cur.fetchall()}


# (table, rows) the last load_entry left out; load_cif.py puts them in its report.
LEFT_OUT = []

VERDICTS = ("preferred", "of_concern", "not_applicable")


def _less(value, by):
    return value if value is None or not by else str(int(value) - by)


def leave_out_free(data: dict) -> list:
    """Drops rows on a free nucleotide (a GMP or CMP that is not in a chain, so label_seq_id is '?'),
    as in 11BQ, 5D4D and 9MTD. A dropped pair takes its annotation and validation with it, and
    NApair's counts drop by the same, so napair_rules.sql still holds. Returns [(table, rows)]."""
    free = lambda r, *cols: any(r.get(c) is None for c in cols)
    pairs = [r for r in data["ndb_base_pair_list"] if free(r, "label_seq_id_1", "label_seq_id_2")]
    unpaired = [r for r in data["ndb_base_unpaired_list"] if free(r, "label_seq_id")]
    if not pairs and not unpaired:
        return []
    gone = {r["id"] for r in pairs}
    model = {r["id"]: r["pdb_model_num"] for r in pairs}
    lost = {}  # model -> {column: how many fewer}
    for r in pairs:
        lost.setdefault(r["pdb_model_num"], {}).setdefault("number_of_basepairs", 0)
        lost[r["pdb_model_num"]]["number_of_basepairs"] += 1
    for r in data["ndb_base_pair_validation"]:
        if r["base_pair_id"] in gone and r.get("napasco_annotation") in VERDICTS:
            col = f"number_of_{r['napasco_annotation']}"
            lost[model[r["base_pair_id"]]][col] = lost[model[r["base_pair_id"]]].get(col, 0) + 1
    for r in unpaired:
        lost.setdefault(r["pdb_model_num"], {}).setdefault("number_of_unpaired", 0)
        lost[r["pdb_model_num"]]["number_of_unpaired"] += 1

    data["ndb_base_pair_list"] = [r for r in data["ndb_base_pair_list"] if r["id"] not in gone]
    data["ndb_base_pair_annotation"] = [r for r in data["ndb_base_pair_annotation"] if r["base_pair_id"] not in gone]
    data["ndb_base_pair_validation"] = [r for r in data["ndb_base_pair_validation"] if r["base_pair_id"] not in gone]
    data["ndb_base_unpaired_list"] = [r for r in data["ndb_base_unpaired_list"] if not free(r, "label_seq_id")]
    for r in data["ndb_base_pair_overall_model"]:
        for col, n in lost.get(r["pdb_model_num"], {}).items():
            r[col] = _less(r.get(col), n)
    total = {}
    for cols in lost.values():
        for col, n in cols.items():
            total[col] = total.get(col, 0) + n
    for r in data["ndb_base_pair_overall"]:
        for col, n in total.items():
            r[col] = _less(r.get(col), n)
    # No scored pair left: the score was only theirs (9O47).
    scored = lambda r: int(r.get("number_of_preferred") or 0) + int(r.get("number_of_of_concern") or 0)
    for t, col in (("ndb_base_pair_overall_model", "napasco_global_model"), ("ndb_base_pair_overall", "napasco_global")):
        for r in data[t]:
            if not scored(r):
                r[col] = None
    return [(t, n) for t, n in (("ndb_base_pair_list", len(pairs)), ("ndb_base_unpaired_list", len(unpaired))) if n]


def load_entry(conn, eid: str, data: dict, known: dict, reload: bool) -> dict:
    """Writes one entry in one transaction. Returns {table: rows}; LEFT_OUT says what was dropped.

    Raises (and rolls back) on any refused row, unknown column or count mismatch.
    """
    LEFT_OUT[:] = leave_out_free(data)
    with conn.transaction():
        cur = conn.cursor()
        if reload:
            # overall cascades to the models, pairs, annotations, validation and unpaired.
            cur.execute("DELETE FROM ndb_base_pair_provenance WHERE entry_id = %s", (eid,))
            cur.execute("DELETE FROM ndb_base_pair_overall WHERE entry_id = %s", (eid,))
        counts = {}
        for t in TABLES:
            rows = data[t]
            counts[t] = len(rows)
            if not rows:
                continue
            # provenance and overall carry entry_id themselves; it must be this entry.
            if "entry_id" in rows[0]:
                other = {r["entry_id"] for r in rows} - {eid}
                if other:
                    raise ValueError(f"{t}: entry_id {sorted(other)} in the file of {eid}")
            cols = [c for c in rows[0] if c != "entry_id"]
            unknown = set(cols) - known[t]
            if unknown:
                raise ValueError(f"{t}: columns not in the table: {sorted(unknown)}")
            with cur.copy(f"COPY {t} (entry_id, {', '.join(cols)}) FROM STDIN") as cp:
                for r in rows:
                    cp.write_row([eid, *(r[c] for c in cols)])
        for t in TABLES:
            cur.execute(f"SELECT count(*) FROM {t} WHERE entry_id = %s", (eid,))
            n = cur.fetchone()[0]
            if n != counts[t]:
                raise ValueError(f"{t}: {n} rows in the database, {counts[t]} in the file")
        return counts


def main() -> int:
    p = argparse.ArgumentParser(description="Load NApair base pairs")
    p.add_argument("--dir", required=True, help="Folder of *_napair.cif files")
    p.add_argument("--only", help="Comma-separated entry ids, e.g. 1A4D,5J8B")
    p.add_argument("--reload", action="store_true", help="Replace entries that already have NApair rows")
    p.add_argument("--env", default=str(Path(__file__).resolve().parents[2] / "interface" / ".env"))
    args = p.parse_args()
    load_env_file(args.env)

    files = sorted(Path(args.dir).glob("*_napair.cif"))
    if args.only:
        want = {x.strip().upper() for x in args.only.split(",")}
        files = [f for f in files if entry_id_from(f) in want]
    if not files:
        log.error("No *_napair.cif files to load in %s", args.dir)
        return 1

    with psycopg.connect(db_uri()) as conn:
        cur = conn.cursor()
        cur.execute("SELECT entry_id FROM loaded_entries")
        in_na3db = {r[0] for r in cur.fetchall()}
        cur.execute("SELECT entry_id FROM ndb_base_pair_overall")
        has_napair = {r[0] for r in cur.fetchall()}
        known = table_columns(cur)
        conn.commit()

        not_in_db = [f for f in files if entry_id_from(f) not in in_na3db]
        files = [f for f in files if entry_id_from(f) in in_na3db]
        done_before = [f for f in files if entry_id_from(f) in has_napair and not args.reload]
        todo = [f for f in files if f not in done_before]
        log.info("%d file(s): %d to load, %d already loaded, %d not in NA3DB",
                 len(todo) + len(done_before) + len(not_in_db), len(todo), len(done_before), len(not_in_db))
        if not_in_db:
            log.info("Not in NA3DB, skipped: %s", " ".join(entry_id_from(f) for f in not_in_db))

        totals = {t: 0 for t in TABLES}
        failed = []
        start = time.time()
        for i, f in enumerate(todo, 1):
            eid = entry_id_from(f)
            try:
                counts = load_entry(conn, eid, parse(f.read_text()), known, args.reload)
                for t, n in counts.items():
                    totals[t] += n
            except Exception as e:  # one bad file must not stop the rest
                failed.append(eid)
                log.error("%s not loaded: %s", eid, str(e).splitlines()[0])
            if i % 50 == 0 or i == len(todo):
                spent = time.time() - start
                log.info("%d/%d entries, %.0f s, about %.0f s left", i, len(todo), spent, spent / i * (len(todo) - i))

    for t in TABLES:
        log.info("  %-30s %9d rows", t, totals[t])
    if failed:
        log.error("%d entr%s failed: %s", len(failed), "y" if len(failed) == 1 else "ies", " ".join(failed))
        return 1
    log.info("All loaded.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
