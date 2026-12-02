"""Makes the 2D layouts: R2DT draws each RNA chain, we keep where each residue sits.

R2DT reads the base pairs from the DNATCO file itself (--basepairs cif), so the
drawing uses the same pairs as our 1D. Which pairs are drawn nested and which as
pseudoknots follows FR3D's rule, as R2DT does with --basepairs fr3d: our copy of
R2DT's cif_basepairs.py (db/r2dt/) is mounted over the original. One JSON file per chain goes to --out;
a chain already there is skipped, so a stopped run can be started again.

    python3 db/make_layouts_2d.py --env-file ../interface/.env \
        --cifs ~/Documents/1500_database/dnatco_extended_1500 --out ~/Documents/1500_database/layouts_2d
"""
import argparse, glob, json, os, shutil, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg

sys.path.insert(0, os.path.dirname(__file__))
from load_cif import load_env_file, external_uri

IMAGE = "docker.io/rnacentral/r2dt@sha256:7636567d28156624629a7a93fc88d2a8de7f895630ab932fae4c321b0aa92a1a"
R2DT = "R2DT 2.3, pr-219, FR3D nesting"
PATCH = Path(__file__).resolve().parent / "r2dt" / "cif_basepairs.py"

# RNA and hybrid chains with base pairs inside the chain; R2DT draws nothing for the rest.
CHAINS = """
SELECT s.entry_id, s.asym_id, min(s.pdb_strand_id)
  FROM pdbx_poly_seq_scheme s
  JOIN entity_poly ep ON ep.entry_id = s.entry_id AND ep.entity_id = s.entity_id
 WHERE ep.type IN ('polyribonucleotide', 'polydeoxyribonucleotide/polyribonucleotide hybrid')
   AND EXISTS (SELECT 1 FROM fr3d_base_pair_list b
                WHERE b.entry_id = s.entry_id AND b.asym_id_1 = s.asym_id AND b.asym_id_2 = s.asym_id)
 GROUP BY 1, 2 ORDER BY 1, 2"""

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
    for rs in tries:
        if len(rs) != len(drawn): continue
        if all(letter(r[1]) is None or same(letter(r[1]), d) for r, d in zip(rs, drawn)):
            return [r[0] for r in rs]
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


def r2dt(cif: Path, auth: str, folder: Path, free: bool):
    cmd = ["podman", "run", "--rm", "-v", f"{cif.parent}:/input:ro", "-v", f"{folder}:/output:rw",
           "-v", f"{PATCH}:/rna/r2dt/utils/cif_basepairs.py:ro", IMAGE, "r2dt.py", "pdb", f"/input/{cif.name}", "/output", "--basepairs", "cif", "--chain", auth]
    if free: cmd += ["--mode", "templatefree"]
    return subprocess.run(cmd, capture_output=True, text=True, timeout=3600)


def one(job, args):
    entry, chain, auth, residues = job
    out = Path(args.out) / f"{entry}_{chain}.json"
    cif = Path(args.cifs) / f"{entry.lower()}.cif"
    t0 = time.time()
    why = "no CIF file" if not cif.exists() else None
    for free in (False, True):
        if why == "no CIF file": break
        with tempfile.TemporaryDirectory(dir=args.work) as tmp:
            try:
                run = r2dt(cif, auth, Path(tmp), free)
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
        jobs = [(e, c, a, conn.execute(RESIDUES, (e, c)).fetchall())
                for e, c, a in chains if f"{e}_{c}" not in done]
    print(f"{len(chains)} chains, {len(chains) - len(jobs)} already made, {len(jobs)} to go", flush=True)

    log = open(Path(args.out) / "log.tsv", "a")
    with ThreadPoolExecutor(args.jobs) as pool:
        for n, row in enumerate(pool.map(lambda j: one(j, args), jobs), 1):
            log.write("\t".join(map(str, row)) + "\n"); log.flush()
            print(n, *row, sep="\t", flush=True)
    shutil.rmtree(args.work, ignore_errors=True)


if __name__ == "__main__":
    main()
