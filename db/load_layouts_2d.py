"""Loads the 2D layouts made by db/make_layouts_2d.py and db/make_group_layouts_2d.py into layout_2d (migration 017).

Each file replaces that chain's row, so it is safe to run again. Files for an
entry or chain the database does not hold are reported and left out. --replace
first empties the table (same transaction), so a chain with no new layout keeps
no old one: use it when the whole set is remade (12.14, NApair pairs).

Run: python3 db/load_layouts_2d.py --dir ~/Documents/1500_database/layouts_2d_napair --replace [--env-file .env]
"""
import argparse, json, os, sys
from pathlib import Path

import psycopg

sys.path.insert(0, os.path.dirname(__file__))
from load_cif import load_env_file, external_uri

UPSERT = """
INSERT INTO layout_2d (entry_id, asym_id, layout, r2dt, width, height, points)
VALUES (%s, %s, %s, %s, %s, %s, %s)
ON CONFLICT (entry_id, asym_id) DO UPDATE
   SET layout = excluded.layout, r2dt = excluded.r2dt, width = excluded.width,
       height = excluded.height, points = excluded.points"""


def row(d: dict) -> tuple:
    """The table row for one layout file; raises if the file is not a layout.

    A chain's points are [label_seq_id, x, y]; a group of strands drawn together
    (make_group_layouts_2d.py, asym_id like "A+B") has [asym_id, label_seq_id, x, y]."""
    points = d["points"]
    size = 4 if "+" in d["asym_id"] else 3
    if not points or not all(len(p) == size for p in points):
        raise ValueError("points must be [label_seq_id, x, y], or [asym_id, label_seq_id, x, y] for a group")
    return (d["entry_id"], d["asym_id"], d["layout"], d["r2dt"],
            d["width"], d["height"], json.dumps(points))


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--dir", required=True)
    p.add_argument("--env-file", default=".env")
    p.add_argument("--replace", action="store_true", help="empty the table first")
    args = p.parse_args()
    load_env_file(args.env_file)

    files = sorted(Path(args.dir).expanduser().glob("*.json"))
    if args.replace and not files:
        sys.exit(f"--replace with no layouts in {args.dir}: nothing changed")
    loaded, missing = 0, []
    with psycopg.connect(external_uri()) as conn:
        chains = {(e, a) for e, a in conn.execute("SELECT entry_id, id FROM struct_asym")}
        if args.replace:
            conn.execute("DELETE FROM layout_2d")
        for f in files:
            r = row(json.load(open(f)))
            if any((r[0], a.split(":")[0]) not in chains for a in r[1].split("+")):  # "A:2" is a crystal copy of A
                missing.append(f.stem)
                continue
            conn.execute(UPSERT, r)
            loaded += 1
    print(f"{loaded} layouts loaded from {len(files)} files")
    if missing:
        print(f"{len(missing)} left out, no such chain:", " ".join(missing[:20]))


if __name__ == "__main__":
    main()
