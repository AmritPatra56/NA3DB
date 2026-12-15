"""Prints SQL that puts back every _refine and _reflns row of the given entries.

Loads before migration 033 kept the first row only. A --reload would redo the
whole entry and drop its NApair rows and 2D layouts with it; this redoes just
the two tables, from the same CIF files.

Run: python3 db/refill_refinement.py /data/cif_files 7JY2 3QBA ... | psql ... -1
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import load_cif as lc  # noqa: E402


def literal(v) -> str:
    if v is None:
        return "NULL"
    if isinstance(v, (int, float)):
        return repr(v)
    return "'" + str(v).replace("'", "''") + "'"


class Printer:
    """Cursor stand-in: prints each row the loader would insert."""
    def executemany(self, sql, rows):
        for r in rows:
            print(sql.replace("%s", "{}").format(*map(literal, r)) + ";")


def main(cif_dir: str, ids: list[str]) -> None:
    for eid in (i.upper() for i in ids):
        path = next(Path(cif_dir).glob(f"{eid.lower()}*.cif"))
        text = path.read_text(encoding="utf-8", errors="replace")
        print(f"DELETE FROM refine WHERE entry_id = '{eid}';")
        print(f"DELETE FROM reflns WHERE entry_id = '{eid}';")
        lc.load_refine(Printer(), eid, text, {})
        lc.load_reflns(Printer(), eid, text, {})


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
