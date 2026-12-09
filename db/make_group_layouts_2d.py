"""Makes 2D layouts of strands that pair with each other (16.5): duplexes and larger groups.

R2DT draws one chain at a time from the pairs inside it, so a duplex (every pair joins
two chains) gets no drawing from make_layouts_2d.py. This does what R2DT's own
multi-chain mode does (utils/multichain.py in the pr-219 image), on NApair's pairs
instead of FR3D's and for DNA as well as RNA:

1. Group the chains: two chains belong together when they share at least MIN_LINK
   canonical cWW pairs (fewer is a contact, like a codon and an anticodon).
2. Pick the order to join the strands in: the one where the most canonical cWW pairs
   are nested (no crossing). Every order up to MAX_BRUTE strands, else greedy.
3. The shape: the largest nested set of canonical cWW pairs, then any other cWW pair
   that crosses none of them. One pair per base; one copy of a base modelled twice.
4. R2DT lays the joined sequence out from that dot-bracket (templatefree). If that
   fails, again with a GAAA loop between strands, whose points are dropped.
5. Keep [asym_id, label_seq_id, x, y] per nucleotide. The page breaks the backbone
   where one strand ends and the next begins.

Left out: groups with a chain R2DT draws from a template (a ribosome keeps its own
picture), and groups where under half the canonical pairs fit without crossing.
One JSON file per group ("1LCD_A+B.json") goes to --out, next to the single-chain
files; a group already there is skipped. Load them with load_layouts_2d.py.

    python3 db/make_group_layouts_2d.py --env-file ../interface/.env \
        --out ~/Documents/1500_database/layouts_2d_napair
"""
import argparse, glob, itertools, json, os, subprocess, sys, tempfile, time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, os.path.dirname(__file__))
from make_layouts_2d import IMAGE, remembered_skips

R2DT = "R2DT 2.3, pr-219, NApair pairs, strands joined"
MIN_LINK = 4
MAX_BRUTE = 6
MIN_NESTED = 0.8
MAX_LENGTH = 1000  # nt in a group; a bigger template-free drawing is unreadable and R2DT can take hours
LOOP = "GAAA"
CANONICAL = {"AU", "UA", "GC", "CG", "GU", "UG"}

# cWW pairs of nucleic-acid chains, first model, asymmetric unit, first annotation;
# a base modelled twice (alt A and B) keeps its first copy only.
PAIRS = """
WITH na AS (SELECT DISTINCT s.entry_id, s.asym_id FROM pdbx_poly_seq_scheme s
              JOIN entity_poly ep ON ep.entry_id = s.entry_id AND ep.entity_id = s.entity_id
             WHERE ep.type IN ('polyribonucleotide', 'polydeoxyribonucleotide',
                               'polydeoxyribonucleotide/polyribonucleotide hybrid')),
p AS (SELECT l.*, COALESCE(l.pdb_model_num, 1) AS m,
             min(COALESCE(l.pdb_model_num, 1)) OVER (PARTITION BY l.entry_id) AS fm,
             (SELECT a.lw_family_name FROM ndb_base_pair_annotation a
               WHERE (a.entry_id, a.base_pair_id) = (l.entry_id, l.id) ORDER BY a.id LIMIT 1) AS fam
        FROM ndb_base_pair_list l
       WHERE COALESCE(l.struct_oper_id_1, '1') = '1' AND COALESCE(l.struct_oper_id_2, '1') = '1'
         AND COALESCE(l.label_alt_id_1, '') IN ('', 'A') AND COALESCE(l.label_alt_id_2, '') IN ('', 'A'))
SELECT p.entry_id, p.label_asym_id_1, p.label_seq_id_1::int, p.label_asym_id_2, p.label_seq_id_2::int
  FROM p
  JOIN na n1 ON (n1.entry_id, n1.asym_id) = (p.entry_id, p.label_asym_id_1)
  JOIN na n2 ON (n2.entry_id, n2.asym_id) = (p.entry_id, p.label_asym_id_2)
 WHERE p.m = p.fm AND p.fam = 'cWW'
 ORDER BY p.entry_id, p.id"""

# Every position of a chain with its base letter (a modified one as its parent's, else N).
RESIDUES = """
SELECT s.entry_id, s.asym_id, s.seq_id, min(COALESCE(c.parent_comp_id, s.mon_id))
  FROM pdbx_poly_seq_scheme s LEFT JOIN chem_comp c ON c.id = s.mon_id
 WHERE s.entry_id = ANY(%s)
 GROUP BY 1, 2, 3 ORDER BY 1, 2, 3"""

TEMPLATED = "SELECT entry_id, asym_id FROM layout_2d WHERE layout <> 'R2R' AND asym_id NOT LIKE '%+%'"
SINGLES = "SELECT entry_id, asym_id FROM layout_2d WHERE asym_id NOT LIKE '%+%'"

# cWW pairs of a chain with a crystal copy of itself (struct_oper_id other than 1 on one side).
COPY_PAIRS = """
SELECT p.entry_id, p.label_asym_id_1, p.label_seq_id_1::int, COALESCE(p.struct_oper_id_1, '1'),
       p.label_seq_id_2::int, COALESCE(p.struct_oper_id_2, '1')
  FROM ndb_base_pair_list p
 WHERE p.label_asym_id_1 = p.label_asym_id_2
   AND (COALESCE(p.struct_oper_id_1, '1') = '1') <> (COALESCE(p.struct_oper_id_2, '1') = '1')
   AND COALESCE(p.pdb_model_num, 1) = 1
   AND COALESCE(p.label_alt_id_1, '') IN ('', 'A') AND COALESCE(p.label_alt_id_2, '') IN ('', 'A')
   AND (SELECT a.lw_family_name FROM ndb_base_pair_annotation a
         WHERE (a.entry_id, a.base_pair_id) = (p.entry_id, p.id) ORDER BY a.id LIMIT 1) = 'cWW'
 ORDER BY p.entry_id, p.id"""

OPERS = """
SELECT entry_id, id, matrix_1_1, matrix_1_2, matrix_1_3, vector_1, matrix_2_1, matrix_2_2, matrix_2_3, vector_2,
       matrix_3_1, matrix_3_2, matrix_3_3, vector_3
  FROM pdbx_struct_oper_list WHERE entry_id = ANY(%s)"""


def two_fold(m) -> bool:
    """A crystal operator [m11, m12, m13, v1, ...] that gives back the chain when applied twice."""
    r = [[float(m[i * 4 + j]) for j in range(4)] for i in range(3)]
    sq = all(abs(sum(r[i][k] * r[k][j] for k in range(3)) - (i == j)) < 1e-3 for i in range(3) for j in range(3))
    back = all(abs(sum(r[i][k] * r[k][3] for k in range(3)) + r[i][3]) < 0.05 for i in range(3))
    return sq and back


def copy_rows(copy_pairs, two_folds, handled):
    """Pairs of a chain with its 2-fold copy as group rows: the copy is its own strand "A:2".

    The file keeps each such pair once (A1 with A'10); the same pair seen from the copy
    (A10 with A'1) is added, so the duplex has all its pairs. Chains already drawn or in a
    group (handled) are left alone."""
    rows = []
    for e, a, s1, o1, s2, o2 in copy_pairs:
        op = o1 if o1 != "1" else o2
        if (e, op) not in two_folds or (e, a) in handled:
            continue
        name = lambda o: a if o == "1" else f"{a}:{op}"
        rows.append((e, name(o1), s1, name(o2), s2))
        rows.append((e, name(o2), s1, name(o1), s2))
    return rows


def letter(code: str) -> str:
    """One base letter: DA is A, a parent code its letter, anything else N."""
    code = (code or "").upper()
    if len(code) == 2 and code[0] == "D": code = code[1]
    return code if code in ("A", "C", "G", "U", "T") else "N"


def canonical(a: str, b: str) -> bool:
    return (a + b).replace("T", "U") in CANONICAL


def groups(pairs, letters, min_link=MIN_LINK):
    """Sets of chains joined, directly or through others, by min_link canonical cWW pairs."""
    links = defaultdict(int)
    for (a, i), (b, j) in pairs:
        if a != b and canonical(letters[a][i], letters[b][j]):
            links[tuple(sorted((a, b)))] += 1
    root = {}
    def find(x):
        while root.setdefault(x, x) != x: x = root[x]
        return x
    for (a, b), n in links.items():
        if n >= min_link: root[find(a)] = find(b)
    out = defaultdict(set)
    for (a, b), n in links.items():
        if n >= min_link: out[find(a)] |= {a, b}
    return sorted(sorted(g) for g in out.values())


def max_nested(arcs):
    """The largest set of arcs (i < j) that do not cross (interval DP, as R2DT's max_noncrossing)."""
    pos = sorted({p for a in arcs for p in a})
    at = {p: k for k, p in enumerate(pos)}
    opener = {}
    for i, j in sorted(arcs):
        opener.setdefault(at[i], at[j])
    n = len(pos)
    best = [[0] * (n + 1) for _ in range(n + 1)]
    get = lambda i, j: best[i][j] if i <= j else 0
    for ln in range(1, n + 1):
        for i in range(n - ln + 1):
            j = i + ln - 1
            v = get(i + 1, j)
            k = opener.get(i)
            if k is not None and k <= j:
                v = max(v, 1 + get(i + 1, k - 1) + get(k + 1, j))
            best[i][j] = v
    kept, stack = [], [(0, n - 1)]
    while stack:
        i, j = stack.pop()
        if i > j: continue
        k = opener.get(i)
        if k is not None and k <= j and best[i][j] == 1 + get(i + 1, k - 1) + get(k + 1, j):
            kept.append((pos[i], pos[k])); stack += [(i + 1, k - 1), (k + 1, j)]
        else:
            stack.append((i + 1, j))
    return sorted(kept)


def crosses(p, q) -> bool:
    (i, j), (k, l) = p, q
    return i < k < j < l or k < i < l < j


def joined(order, lengths, loop=""):
    """Where each strand starts once they are joined in this order (with loop between)."""
    start, at = {}, 0
    for c in order:
        start[c] = at
        at += lengths[c] + len(loop)
    return start, at - len(loop)


def one_per_base(pairs, letters):
    """Each base in one pair at most: canonical pairs first, then in database order."""
    used, out = set(), []
    for p in sorted(pairs, key=lambda p: not canonical(letters[p[0][0]][p[0][1]], letters[p[1][0]][p[1][1]])):
        if p[0] not in used and p[1] not in used:
            used |= {p[0], p[1]}; out.append(p)
    return out


def shape(order, pairs, letters, lengths, loop=""):
    """The joined dot-bracket for this order: (canonical nested count, canonical total, dot-bracket)."""
    start, n = joined(order, lengths, loop)
    def arc(p):
        (a, i), (b, j) = p
        x, y = start[a] + i - 1, start[b] + j - 1
        return (min(x, y), max(x, y))
    can = [arc(p) for p in pairs if canonical(letters[p[0][0]][p[0][1]], letters[p[1][0]][p[1][1]])]
    other = sorted((arc(p) for p in pairs if not canonical(letters[p[0][0]][p[0][1]], letters[p[1][0]][p[1][1]])),
                   key=lambda a: (a[1] - a[0], a[0]))
    kept = max_nested(can)
    count = len(kept)
    for a in other:
        if not any(crosses(a, q) for q in kept): kept.append(a)
    db = ["."] * n
    for i, j in kept: db[i], db[j] = "(", ")"
    return count, len(can), "".join(db)


def greedy_order(chains, pairs):
    """Above MAX_BRUTE strands: put the most strongly paired chains next to each other (as R2DT)."""
    weight = defaultdict(int)
    for (a, _), (b, _) in pairs:
        if a != b: weight[frozenset((a, b))] += 1
    order, left = [chains[0]], set(chains[1:])
    while left:
        nxt = max(sorted(left), key=lambda c: weight[frozenset((order[-1], c))])
        order.append(nxt); left.discard(nxt)
    return order


def best_order(chains, pairs, letters, lengths):
    """The order with the most nested canonical pairs; ties go to the first in sorted order."""
    orders = itertools.permutations(chains) if len(chains) <= MAX_BRUTE else [greedy_order(chains, pairs)]
    best = None
    for order in orders:
        count = shape(order, pairs, letters, lengths)[0]
        if best is None or count > best[0]: best = (count, list(order))
    return best[1]


def r2dt(fasta: Path, folder: Path):
    cmd = ["podman", "run", "--rm", "-v", f"{fasta.parent}:/input:ro", "-v", f"{folder}:/output:rw",
           IMAGE, "r2dt.py", "templatefree", f"/input/{fasta.name}", "/output"]
    return subprocess.run(cmd, capture_output=True, text=True, timeout=300)


def read_layout(folder: Path, seq: str, keys: list):
    """[asym, seq_id, x, y] per kept nucleotide (keys[k] None for a loop letter), or the reason there is none."""
    files = glob.glob(f"{folder}/results/json/*.colored.json")
    if not files:
        return None, "no drawing"
    mol = json.load(open(files[0]))["rnaComplexes"][0]["rnaMolecules"][0]
    drawn = sorted((r for r in mol["sequence"] if r["residueName"] not in ("5'", "3'")), key=lambda r: r["residueIndex"])
    names = "".join(r["residueName"].upper() for r in drawn)
    if names.replace("T", "U") != seq.replace("T", "U"):
        return None, "letters do not match"
    kept = [(k, r) for k, r in zip(keys, drawn) if k]
    xs = [r["x"] for _, r in kept]; ys = [r["y"] for _, r in kept]
    x0, y0 = min(xs), min(ys)
    return {"width": round(max(xs) - x0, 1), "height": round(max(ys) - y0, 1),
            "points": [[a, i, round(r["x"] - x0, 1), round(r["y"] - y0, 1)] for (a, i), r in kept]}, None


def layout_name(folder: Path) -> str:
    meta = glob.glob(f"{folder}/results/tsv/metadata.tsv")
    return open(meta[0]).read().split("\t")[1].strip() if meta else "R2R"


def one(job, args):
    entry, order, pairs, letters, lengths = job
    name = f"{entry}_{'+'.join(order)}"
    t0 = time.time()
    why = None
    for loop in ("", LOOP):
        _, _, db = shape(order, pairs, letters, lengths, loop)
        seq, keys = [], []
        for n, c in enumerate(order):
            if n and loop: seq += list(loop); keys += [None] * len(loop)
            seq += [letters[c].get(i, "N") for i in range(1, lengths[c] + 1)]
            keys += [(c, i) for i in range(1, lengths[c] + 1)]
        seq = "".join(seq)
        with tempfile.TemporaryDirectory(dir=args.work) as tmp:
            fasta = Path(tmp) / f"{name}.fasta"
            # R2DT takes U for T and needs a known letter: N becomes U only for the layout.
            fasta.write_text(f">{name.replace('+', '_')}\n{seq.replace('T', 'U').replace('N', 'U')}\n{db}\n")
            out = Path(tmp) / "out"
            out.mkdir()
            try:
                run = r2dt(fasta, out)
                kept, why = read_layout(out, seq.replace("N", "U"), keys)
                if run.returncode and not kept:
                    why = "R2DT failed: " + (run.stderr.strip().splitlines() or ["?"])[-1][:120]
            except subprocess.TimeoutExpired:
                kept, why = None, "R2DT took over 5 minutes"
            if kept:
                kept = {"entry_id": entry, "asym_id": "+".join(order), "layout": layout_name(out),
                        "r2dt": R2DT + (" with loops" if loop else ""), **kept, "seconds": round(time.time() - t0)}
                json.dump(kept, open(Path(args.out) / f"{name}.json", "w"))
                return entry, "+".join(order), "ok", kept["layout"] + (" loop" if loop else ""), round(time.time() - t0)
    return entry, "+".join(order), "skip", why, round(time.time() - t0)


def plan(rows, residues, templated):
    """The groups to draw per entry, and the ones left out with why."""
    by_entry = defaultdict(list)
    for e, a1, s1, a2, s2 in rows:
        by_entry[e].append(((a1, s1), (a2, s2)))
    jobs, left = [], []
    for e, raw in by_entry.items():
        letters = {c: {i: letter(m) for i, m in rs} for c, rs in residues.get(e, {}).items()}
        raw = [p for p in raw if p[0][0] in letters and p[1][0] in letters
               and p[0][1] in letters[p[0][0]] and p[1][1] in letters[p[1][0]]]
        pairs = one_per_base(raw, letters)
        for g in groups(pairs, letters):
            name = f"{e}_{'+'.join(g)}"
            if any((e, c) in templated for c in g):
                left.append((name, "a chain is drawn from an R2DT template")); continue
            lengths = {c: max(letters[c]) for c in g}
            if sum(lengths.values()) > MAX_LENGTH:
                left.append((name, f"{sum(lengths.values())} nt, too big to draw")); continue
            inside = [p for p in pairs if p[0][0] in g and p[1][0] in g]
            order = best_order(g, inside, letters, lengths)
            count, total, _ = shape(order, inside, letters, lengths)
            if total and count / total < MIN_NESTED:
                left.append((name, f"only {count} of {total} canonical pairs fit without crossing")); continue
            jobs.append((e, order, inside, letters, lengths))
    return jobs, left


def main():
    import psycopg
    from load_cif import load_env_file, external_uri
    p = argparse.ArgumentParser()
    p.add_argument("--env-file", default=".env")
    p.add_argument("--out", required=True)
    p.add_argument("--jobs", type=int, default=4)
    p.add_argument("--only", help="comma-separated entries, e.g. 1LCD,3BI3")
    p.add_argument("--retry", action="store_true", help="try again the groups an earlier run could not draw")
    args = p.parse_args()
    load_env_file(args.env_file)
    os.makedirs(args.out, exist_ok=True)
    args.work = tempfile.mkdtemp(prefix="r2dt_groups_")

    with psycopg.connect(external_uri()) as conn:
        rows = conn.execute(PAIRS).fetchall()
        if args.only:
            want = set(args.only.split(","))
            rows = [r for r in rows if r[0] in want]
        residues = defaultdict(lambda: defaultdict(list))
        for e, a, i, m in conn.execute(RESIDUES, (sorted({r[0] for r in rows}),)):
            residues[e][a].append((i, m))
        templated = set(conn.execute(TEMPLATED).fetchall())
        singles = set(conn.execute(SINGLES).fetchall())
        copies = [r for r in conn.execute(COPY_PAIRS).fetchall() if not args.only or r[0] in want]
        two_folds = {(r[0], r[1]) for r in conn.execute(OPERS, (sorted({r[0] for r in copies}),)) if two_fold(r[2:])}
        for e, a, i, m in conn.execute(RESIDUES, (sorted({r[0] for r in copies} - set(residues)),)):
            residues[e][a].append((i, m))
    jobs, left = plan(rows, residues, templated)
    # Chains that pair only with a crystal copy of themselves (16.5): drawn with that copy.
    handled = singles | {(j[0], c) for j in jobs for c in j[1]} | \
              {(n.split("_")[0], c) for n, _ in left for c in n.split("_")[1].split("+")}
    more = copy_rows(copies, two_folds, handled)
    for e, a, _, b, _ in more:
        for c in (a, b):
            residues[e][c] = residues[e][c.split(":")[0]]
    copy_jobs, copy_left = plan(more, residues, templated)
    jobs, left = jobs + copy_jobs, left + copy_left
    done = {f.stem for f in Path(args.out).glob("*.json")}
    failed = set() if args.retry else remembered_skips(Path(args.out) / "log_groups.tsv") - done
    todo = [j for j in jobs if f"{j[0]}_{'+'.join(j[1])}" not in done | failed]
    print(f"{len(jobs)} groups, {len(jobs) - len(todo)} already made or could not be drawn before "
          f"(--retry tries those), {len(todo)} to go, {len(left)} left out", flush=True)

    log = open(Path(args.out) / "log_groups.tsv", "a")
    for name, why in left:
        log.write(f"{name}\t\tleft out\t{why}\t0\n")
    with ThreadPoolExecutor(args.jobs) as pool:
        for n, row in enumerate(pool.map(lambda j: one(j, args), todo), 1):
            log.write("\t".join(map(str, row)) + "\n"); log.flush()
            print(n, *row, sep="\t", flush=True)


if __name__ == "__main__":
    main()
