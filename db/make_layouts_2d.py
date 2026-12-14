"""Makes the 2D layouts: R2DT draws each RNA chain, we keep where each residue sits.

R2DT draws NApair's base pairs (12.14): for each chain we write its pairs from the
database (first model, first annotation, as the site shows them) to a small file,
and our copy of R2DT's cif_basepairs.py (db/r2dt/), mounted over the original,
reads that file instead of the pair loops in the DNATCO file. Which pairs are drawn
nested and which as pseudoknots: shortest canonical pairs first (see _crossing_numbers).
One JSON file per chain goes to --out; a chain already there is skipped, so a
stopped run can be started again, and so is a chain an earlier run could not
draw (log.tsv; --retry tries those again). Load them with load_layouts_2d.py --replace.
--cifs holds {id}_annotated.cif (Kuba's files) or {id}.cif.

    python3 db/make_layouts_2d.py --env-file ../interface/.env \
        --cifs ~/Documents/1500_database/dnatco_extended_1500 --out ~/Documents/1500_database/layouts_2d_napair
"""
import argparse, glob, json, os, shutil, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg
from gemmi import cif

sys.path.insert(0, os.path.dirname(__file__))
from load_cif import load_env_file, external_uri

IMAGE = "docker.io/rnacentral/r2dt@sha256:7636567d28156624629a7a93fc88d2a8de7f895630ab932fae4c321b0aa92a1a"
R2DT = "R2DT 2.3, pr-219, NApair pairs"
PATCH = Path(__file__).resolve().parent / "r2dt" / "cif_basepairs.py"

# NApair's pairs inside one chain, in the asymmetric unit, from the entry's first model;
# each pair with its first annotation's family (as the site shows it, 12.9).
INSIDE = """
SELECT entry_id, asym_id, id, seq_1, seq_2
  FROM (SELECT l.entry_id, l.label_asym_id_1 AS asym_id, l.id, l.label_seq_id_1 AS seq_1, l.label_seq_id_2 AS seq_2,
               COALESCE(l.pdb_model_num, 1) AS model,
               min(COALESCE(l.pdb_model_num, 1)) OVER (PARTITION BY l.entry_id) AS first_model,
               l.label_asym_id_1 = l.label_asym_id_2
                 AND COALESCE(l.struct_oper_id_1, '1') = '1' AND COALESCE(l.struct_oper_id_2, '1') = '1' AS inside
          FROM ndb_base_pair_list l {where}) p
 WHERE model = first_model AND inside"""

# RNA, DNA and hybrid chains with such pairs; R2DT draws nothing for the rest.
CHAINS = """
WITH inside AS (SELECT DISTINCT entry_id, asym_id FROM (""" + INSIDE.format(where="") + """) i)
SELECT s.entry_id, s.asym_id, min(s.pdb_strand_id)
  FROM pdbx_poly_seq_scheme s
  JOIN inside USING (entry_id, asym_id)
  JOIN entity_poly ep ON ep.entry_id = s.entry_id AND ep.entity_id = s.entity_id
 WHERE ep.type IN ('polyribonucleotide', 'polydeoxyribonucleotide', 'polydeoxyribonucleotide/polyribonucleotide hybrid')
 GROUP BY 1, 2 ORDER BY 1, 2"""

PAIRS = """
SELECT i.seq_1, i.seq_2,
       (SELECT a.lw_family_name FROM ndb_base_pair_annotation a
         WHERE (a.entry_id, a.base_pair_id) = (i.entry_id, i.id) ORDER BY a.id LIMIT 1)
  FROM (""" + INSIDE.format(where="WHERE l.entry_id = %(e)s") + """) i
 WHERE i.asym_id = %(c)s ORDER BY i.id"""

# The same "modelled" rule as the 1D (search.js).
RESIDUES = """
SELECT seq_id, min(mon_id), min(auth_seq_num),
       bool_or(auth_mon_id IS NOT NULL AND auth_mon_id NOT IN ('?', ''))
  FROM pdbx_poly_seq_scheme WHERE entry_id = %s AND asym_id = %s
 GROUP BY seq_id ORDER BY seq_id"""


def letter(code: str):
    """One letter for a plain nucleotide, None for a modified one (not checked)."""
    code = code.upper()
    if code in ("A", "C", "G", "U", "T"): return code
    if code in ("DA", "DC", "DG", "DT", "DU"): return code[1]
    return None


def same(a, b) -> bool:
    return a == b or {a, b} == {"T", "U"}


def place(drawn: str, residues: list):
    """label_seq_id of each drawn residue, or None if no reading fits every letter.

    R2DT draws only modelled residues (sometimes all), and drops one numbered 0.
    """
    tries = (
        residues,
        [r for r in residues if r[3]],
        [r for r in residues if r[3] and r[2] != "0"],
    )
    fits = lambda rs: all(letter(r[1]) is None or same(letter(r[1]), d) for r, d in zip(rs, drawn))
    for rs in tries:
        if len(rs) == len(drawn) and fits(rs):
            return [r[0] for r in rs]
    # A template can leave out ends it has no place for, like a tRNA's CCA tail (1EHZ):
    # the drawing is then one run of the modelled residues, if it fits in only one place.
    for rs in tries[1:]:
        found = {tuple(r[0] for r in rs[k:k + len(drawn)]) for k in range(len(rs) - len(drawn) + 1)
                 if fits(rs[k:k + len(drawn)])}
        if len(found) == 1:
            return list(found.pop())
    return None


def layout(entry: str, chain: str, residues: list, folder: Path):
    """The kept part of R2DT's drawing, or the reason there is none."""
    files = glob.glob(f"{folder}/results/results/json/*.colored.json")
    if not files:
        return None, "no drawing"
    mol = json.load(open(files[0]))["rnaComplexes"][0]["rnaMolecules"][0]
    drawn = [r for r in mol["sequence"] if r["residueName"] not in ("5'", "3'")]
    drawn.sort(key=lambda r: r["residueIndex"])
    ids = place("".join(r["residueName"].upper() for r in drawn), residues)
    if ids is None:
        return None, "letters do not match"
    meta = glob.glob(f"{folder}/results/results/tsv/metadata.tsv")
    how = open(meta[0]).read().split("\t")[1].strip() if meta else ""
    xs = [r["x"] for r in drawn]; ys = [r["y"] for r in drawn]
    x0, y0 = min(xs), min(ys)
    return {
        "entry_id": entry, "asym_id": chain, "layout": how, "r2dt": R2DT,
        "width": round(max(xs) - x0, 1), "height": round(max(ys) - y0, 1),
        "points": [[i, round(r["x"] - x0, 1), round(r["y"] - y0, 1)] for i, r in zip(ids, drawn)],
    }, None


def chain_cif(src: Path, asym: str, out: Path) -> None:
    """Copy the CIF with atom_site cut to one chain of the first model, each residue
    numbered by its position and without insertion codes, so R2DT keeps every residue
    and its numbers match the pairs file. The other tables stay (R2DT checks for them)."""
    doc = cif.read(str(src))
    block = doc[0]
    table = block.find_mmcif_category("_atom_site.")
    tags = [t[len("_atom_site."):] for t in table.tags]
    col = {t: i for i, t in enumerate(tags)}
    rows = [list(r) for r in table if r[col["label_asym_id"]] == asym]
    first = min(int(r[col["pdbx_PDB_model_num"]]) for r in rows)
    rows = [r for r in rows if int(r[col["pdbx_PDB_model_num"]]) == first]
    for r in rows:
        r[col["auth_seq_id"]] = r[col["label_seq_id"]]
        r[col["pdbx_PDB_ins_code"]] = "?"
    block.set_mmcif_category("_atom_site.", {t: [r[i] for r in rows] for t, i in col.items()}, raw=True)
    doc.write_file(str(out))


def cif_path(cifs, entry: str) -> Path:
    """Kuba's {id}_annotated.cif, or the older {id}.cif (may not exist)."""
    for name in (f"{entry.lower()}_annotated.cif", f"{entry.lower()}.cif"):
        p = Path(cifs) / name
        if p.exists():
            return p
    return p


# Skips that come out the same on every try (up to an hour each): a restart
# does not repeat them, --retry does. "no CIF file" and "R2DT failed" may be
# passing troubles (a missing mount, a full disk), so those are tried again.
LASTING = ("letters do not match", "no drawing", "R2DT took over")


def remembered_skips(log: Path) -> set:
    """ENTRY_CHAIN (or ENTRY_A+B for a group) of every lasting skip in an earlier run's log."""
    if not log.exists():
        return set()
    out = set()
    for line in log.read_text().splitlines():
        f = line.split("\t")
        if len(f) >= 4 and f[2] == "skip" and f[3].startswith(LASTING):
            out.add(f"{f[0]}_{f[1]}")
    return out


def pairs_tsv(rows) -> str:
    """The NA3DB_PAIRS file our cif_basepairs.py reads: the two positions and family per pair
    (positions, since chain_cif numbers the chain by position)."""
    return "".join(f"{a}\t{b}\t{lw}\n" for a, b, lw in rows)


def r2dt(cif: Path, auth: str, folder: Path, free: bool, pairs: Path):
    cmd = ["podman", "run", "--rm", "-v", f"{cif.parent}:/input:ro", "-v", f"{folder}:/output:rw",
           "-v", f"{PATCH}:/rna/r2dt/utils/cif_basepairs.py:ro",
           "-v", f"{pairs}:/na3db_pairs.tsv:ro", "-e", "NA3DB_PAIRS=/na3db_pairs.tsv", IMAGE, "r2dt.py", "pdb", f"/input/{cif.name}", "/output", "--basepairs", "cif", "--chain", auth]
    if free: cmd += ["--mode", "templatefree"]
    return subprocess.run(cmd, capture_output=True, text=True, timeout=3600)


def one(job, args):
    entry, chain, auth, residues, pairs = job
    out = Path(args.out) / f"{entry}_{chain}.json"
    pairs_file = Path(args.work) / f"{entry}_{chain}.pairs.tsv"
    pairs_file.write_text(pairs_tsv(pairs))
    src = cif_path(args.cifs, entry)
    t0 = time.time()
    why = "no CIF file" if not src.exists() else None
    if not why:
        # Numbered by position, as the pairs file is (see chain_cif).
        cif = Path(args.work) / f"{entry}_{chain}" / f"{entry.lower()}.cif"
        cif.parent.mkdir(exist_ok=True)
        chain_cif(src, chain, cif)
    for free in (False, True):
        if why == "no CIF file": break
        with tempfile.TemporaryDirectory(dir=args.work) as tmp:
            try:
                run = r2dt(cif, auth, Path(tmp), free, pairs_file)
                kept, why = layout(entry, chain, residues, Path(tmp))
                if run.returncode and not kept:
                    why = "R2DT failed: " + (run.stderr.strip().splitlines() or ["?"])[-1][:120]
            except subprocess.TimeoutExpired:
                kept, why = None, "R2DT took over an hour"
        if kept:
            kept["seconds"] = round(time.time() - t0)
            json.dump(kept, open(out, "w"))
            return entry, chain, "ok", kept["layout"], round(time.time() - t0)
        if why == "letters do not match": break
    return entry, chain, "skip", why, round(time.time() - t0)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--env-file", default=".env")
    p.add_argument("--cifs", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--jobs", type=int, default=4)
    p.add_argument("--only", help="comma-separated ENTRY_CHAIN, e.g. 9CFN_A")
    p.add_argument("--retry", action="store_true", help="try again the chains an earlier run could not draw")
    args = p.parse_args()
    load_env_file(args.env_file)
    os.makedirs(args.out, exist_ok=True)
    args.work = tempfile.mkdtemp(prefix="r2dt_")

    with psycopg.connect(external_uri()) as conn:
        chains = conn.execute(CHAINS).fetchall()
        if args.only:
            want = set(args.only.split(","))
            chains = [c for c in chains if f"{c[0]}_{c[1]}" in want]
        done = {f.stem for f in Path(args.out).glob("*.json")}
        failed = set() if args.retry else remembered_skips(Path(args.out) / "log.tsv") - done
        jobs = [(e, c, a, conn.execute(RESIDUES, (e, c)).fetchall(), conn.execute(PAIRS, {"e": e, "c": c}).fetchall())
                for e, c, a in chains if f"{e}_{c}" not in done | failed]
    print(f"{len(chains)} chains, {len(chains) - len(jobs)} already made or could not be drawn before "
          f"(--retry tries those), {len(jobs)} to go", flush=True)

    log = open(Path(args.out) / "log.tsv", "a")
    with ThreadPoolExecutor(args.jobs) as pool:
        for n, row in enumerate(pool.map(lambda j: one(j, args), jobs), 1):
            log.write("\t".join(map(str, row)) + "\n"); log.flush()
            print(n, *row, sep="\t", flush=True)
    shutil.rmtree(args.work, ignore_errors=True)


if __name__ == "__main__":
    main()
