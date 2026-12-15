#!/usr/bin/env python3
"""Loads DNATCO-extended mmCIF files into PostgreSQL (tiers T1-T9), and the
NApair base pairs when the file holds them too (Kuba's {id}_annotated.cif).

Usage:
    python3 db/load_cif.py --cif 6cly.cif
    python3 db/load_cif.py --cif-dir ./dnatco_extended_1500
    python3 db/load_cif.py --cif-dir /data/cif_files     # {id}_annotated.cif
    python3 db/load_cif.py --cif-dir <dir> --reload

Files with NApair pairs need the curated set first: db/load_napair_curated.py.
"""

import os, re, sys, time, logging, argparse, subprocess, traceback
import importlib.util
from pathlib import Path
from datetime import date

from functools import lru_cache

import psycopg
from gemmi import cif

# By path, so it works however this file is run or imported.
_spec = importlib.util.spec_from_file_location("load_napair", Path(__file__).with_name("load_napair.py"))
ln = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ln)

# Embedded mode only; missing is fine, the normal path uses a real server.
try:
    import pgserver
except ImportError:
    pgserver = None

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("nadb_pg")

# Embedded mode builds from nothing, so it needs the schema itself.
SCHEMA_FILE = Path(__file__).parent / "migrations" / "001_init.sql"
PGDATA_DIR  = Path(__file__).parent.parent / "nadb_pgdata"
DB_NAME     = "nadb"
ATOM_BATCH  = 5_000

def load_env_file(path):
    """Reads KEY=value lines from .env; a variable already set in the shell wins."""
    p = Path(path)
    if not p.exists():
        return
    for line in p.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


def external_uri():
    """Connection details from the environment, the five variables the
    application already uses. Returns None when DB_HOST is not set, which
    means fall back to the embedded server.
    """
    if not os.environ.get("DB_HOST"):
        return None

    return (
        f"host={os.environ['DB_HOST']} "
        f"port={os.environ.get('DB_PORT', '5432')} "
        f"dbname={os.environ.get('DB_NAME', 'na3db')} "
        f"user={os.environ['DB_USER']} "
        f"password={os.environ.get('DB_PASSWORD', '')}"
    )


def backup_before_load(folder):
    """A pg_dump of the database about to be loaded, so a bad load can be
    undone as a whole. Written to a .part file first and renamed when done,
    the same as deploy/backup.sh, so a failed dump never looks like a good one.
    Returns the file, or stops the program if the dump fails.
    """
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    name = os.environ.get("DB_NAME", "na3db")
    target = folder / f"{name}-before-load-{time.strftime('%Y-%m-%d-%H%M%S')}.dump"
    part = target.with_name(target.name + ".part")

    log.info("Backing up %s to %s ...", name, target)
    env = {**os.environ, "PGPASSWORD": os.environ.get("DB_PASSWORD", "")}
    done = subprocess.run(
        ["pg_dump", "-Fc", "-h", os.environ["DB_HOST"], "-p", os.environ.get("DB_PORT", "5432"),
         "-U", os.environ["DB_USER"], "-d", name, "-f", str(part)],
        env=env, capture_output=True, text=True)
    if done.returncode != 0:
        part.unlink(missing_ok=True)
        log.error("Backup failed, nothing was loaded: %s", done.stderr.strip())
        sys.exit(1)
    part.rename(target)
    log.info("  backup written (%.1f MB)", target.stat().st_size / 1e6)
    return target


def _marker(folder):
    return Path(folder) / f"{os.environ.get('DB_NAME', 'na3db')}-load-in-progress"


def backup_once(folder):
    """One backup per load. A restart of an unfinished load (a marker file
    names its backup) keeps that backup instead of dumping the half-loaded
    database again. A marker older than 3 days is ignored: that is a new load.
    """
    marker = _marker(folder)
    if marker.exists() and time.time() - marker.stat().st_mtime < 3 * 86400:
        dump = Path(folder) / marker.read_text().strip()
        if dump.exists():
            log.info("Restart of an unfinished load: keeping its backup %s", dump)
            return dump
    dump = backup_before_load(folder)
    marker.write_text(dump.name + "\n")
    return dump


def load_finished(folder):
    _marker(folder).unlink(missing_ok=True)


def refresh_doc(db_uri):
    """Rebuilds the search document; CONCURRENTLY keeps it readable meanwhile."""
    log.info("Rebuilding the search document ...")
    try:
        with psycopg.connect(db_uri) as conn:
            conn.autocommit = True          # REFRESH CONCURRENTLY cannot run in a transaction
            with conn.cursor() as cur:
                cur.execute("REFRESH MATERIALIZED VIEW CONCURRENTLY doc")
        log.info("  doc rebuilt")
    except Exception as e:
        log.error("  could not rebuild doc: %s", e)
        log.error("  the search box will be stale until you run:")
        log.error("    psql -d $DB_NAME -c 'REFRESH MATERIALIZED VIEW CONCURRENTLY doc'")


def check_loaded(conn, ids, with_pairs):
    """What a structure page would miss, for every entry given: [(id, problem)]."""
    with conn.cursor() as cur:
        cur.execute("""
            SELECT u.id,
                   EXISTS (SELECT 1 FROM entity_poly p WHERE p.entry_id = u.id),
                   EXISTS (SELECT 1 FROM struct_asym s WHERE s.entry_id = u.id),
                   EXISTS (SELECT 1 FROM atom_site a WHERE a.entry_id = u.id),
                   EXISTS (SELECT 1 FROM ndb_base_pair_overall b WHERE b.entry_id = u.id)
            FROM unnest(%s::text[]) AS u(id) ORDER BY u.id""", (list(ids),))
        problems = []
        for eid, poly, chains, atoms, pairs in cur.fetchall():
            if not poly:
                problems.append((eid, "no polymer"))
            if not chains:
                problems.append((eid, "no chains"))
            if not atoms:
                problems.append((eid, "no atoms"))
            if eid in with_pairs and not pairs:
                problems.append((eid, "no NApair pairs"))
        return problems


def entry_id_from(path):
    """The PDB id a file holds, taken from its name: 1b23.cif and
    1b23_annotated.cif are both 1B23. Checked against all 1,489 old files and
    Kuba's 21,553: the name always matches the data_ block inside."""
    return Path(path).stem.split("_")[0].upper()


def curated_set_loaded(conn):
    with conn.cursor() as cur:
        cur.execute("SELECT EXISTS (SELECT 1 FROM ndb_base_pair_list_curated)")
        return cur.fetchone()[0]


def load_pairs(conn, entry_id, text):
    """The NApair tables inside the same file, in the entry's transaction.
    Old DNATCO files have none. Raises on any problem, so the whole entry is
    rolled back: a structure is never saved without its pairs."""
    data = ln.rows(_block(text))
    if not any(data.values()):
        return {}
    if not curated_set_loaded(conn):
        raise ValueError("NApair pairs need the curated set: run db/load_napair_curated.py first")
    with conn.cursor() as cur:
        known = ln.table_columns(cur)
    S = ln.load_entry(conn, entry_id, data, known, reload=False)
    log.info("    NApair: %d pairs, %d unpaired", S["ndb_base_pair_list"], S["ndb_base_unpaired_list"])
    return S


def already_loaded(conn):
    """The entries that finished. Anything in `entry` but not here is partial."""
    with conn.cursor() as cur:
        cur.execute("SELECT entry_id FROM loaded_entries")
        return {r[0] for r in cur.fetchall()}


def clean_partial_entries(conn):
    """Removes any structure that was being written when a previous run stopped.

    Deleting the entry is enough: all 30 tables that reference it are
    ON DELETE CASCADE, so the atoms, authors and NtC steps go with it.
    """
    with conn.cursor() as cur:
        cur.execute("""
            SELECT id FROM entry
            WHERE id NOT IN (SELECT entry_id FROM loaded_entries)
        """)
        partial = [r[0] for r in cur.fetchall()]

        if not partial:
            return []

        log.warning("Found %d partial entr%s from an interrupted run: %s",
                    len(partial), "y" if len(partial) == 1 else "ies",
                    ", ".join(partial[:10]) + ("..." if len(partial) > 10 else ""))
        cur.execute("DELETE FROM entry WHERE id = ANY(%s)", (partial,))
        conn.commit()
        log.warning("Deleted them. They will be loaded again.")
        return partial


def mark_loaded(conn, cur, entry_id, path):
    """Records that a file finished, fills in the columns that are derived
    from its rows rather than read from the file, and saves the entry.

    This is the only save for an entry: its rows, a --reload's removal of the
    old copy, and the loaded_entries row all become visible together, so a
    reader sees the old version or the new one, never half of either.
    """
    # has_nonstandard_residue is stored (migrations 006, 010): nucleic-acid chains only.
    cur.execute("""
        UPDATE entry SET has_nonstandard_residue = EXISTS (
            SELECT 1 FROM entity_poly_seq eps
            JOIN entity_poly ep ON ep.entry_id = eps.entry_id
                               AND ep.entity_id = eps.entity_id
            JOIN chem_comp cc ON cc.id = eps.mon_id
            WHERE eps.entry_id = %s
              AND ep.type ILIKE '%%nucleotide%%'
              AND cc.mon_nstd_flag = 'n'
        ) WHERE id = %s
    """, (entry_id, entry_id))
    # Every polymer chain, whatever its type (migration 018).
    cur.execute("UPDATE entry SET analog_families = analog_families_of(%s) WHERE id = %s",
                (entry_id, entry_id))
    # Shown on the page; counted here once, not from atom_site on each visit (migration 026).
    cur.execute("UPDATE entry SET atom_count = atom_count_of(%s) WHERE id = %s", (entry_id, entry_id))
    # Same sequence lists each chain and picks the best model from these (migrations 027, 028).
    cur.execute("DELETE FROM chain_numbers WHERE entry_id = %s", (entry_id,))
    cur.execute("INSERT INTO chain_numbers SELECT * FROM chain_numbers_calc WHERE entry_id = %s", (entry_id,))

    cur.execute("""
        INSERT INTO loaded_entries (entry_id, source) VALUES (%s, %s)
        ON CONFLICT (entry_id) DO UPDATE SET loaded_at = now()
    """, (entry_id, os.path.basename(path)))
    conn.commit()


# Tables the structure pages cannot do without. If one fails, the entry is
# not saved, so the next run tries it again. Other tables may be skipped.
MUST = {"entry", "entity", "entity_poly", "entity_poly_seq", "struct_asym",
        "pdbx_poly_seq_scheme", "atom_site"}

# (table, reason) for each table the entry being loaded lost; load_one resets it.
SKIPS = []


def load_one(conn, path, entry_id, reload=False):
    """Loads one file as a single transaction and returns the row counts, or {}
    if the entry could not be loaded (then nothing is saved). SKIPS says
    which tables it lost and why.

    With reload, the old copy is removed in the same transaction (or rows
    would double in the tables with generated ids), so readers keep seeing it
    until the new one is complete. An exception rolls everything back.
    """
    SKIPS.clear()
    try:
        with conn.cursor() as cur:
            if reload:
                # NApair rows go too: their tables cascade from entry.
                cur.execute("DELETE FROM entry WHERE id = %s", (entry_id,))
            text = Path(path).read_text(encoding="utf-8", errors="replace")
            S = process_cif(cur, conn, path, text)
            lost = [t for t, _ in SKIPS if t in MUST]
            if S and lost:
                log.error("  ✗ %s not saved: %s failed", entry_id, ", ".join(lost))
                S = {}
            if S:
                S.update(load_pairs(conn, entry_id, text))
                mark_loaded(conn, cur, entry_id, path)
            else:
                conn.rollback()
            return S
    except BaseException:
        conn.rollback()
        raise


ALL_TABLES = [
    # T1
    "entry", "pdbx_database_status", "struct", "citation", "citation_author",
    # T2
    "entity", "entity_poly", "entity_poly_seq", "entity_src_gen", "entity_src_nat",
    "pdbx_entity_src_syn", "pdbx_entity_nonpoly",
    # T3
    "struct_asym", "pdbx_poly_seq_scheme", "struct_ref", "struct_ref_seq",
    "pdbx_struct_assembly", "pdbx_struct_oper_list",
    "pdbx_struct_assembly_gen", "pdbx_struct_assembly_gen_asym",
    # T4
    "atom_site", "atom_sites", "database_pdb_matrix",
    # T5
    "struct_conf_type", "struct_conf",
    "struct_sheet", "struct_sheet_order", "struct_sheet_range", "pdbx_struct_sheet_hbond",
    # T6
    "exptl", "cell", "symmetry", "reflns", "diffrn", "refine", "em_3d_reconstruction",
    # T7
    "chem_comp",
    # T8
    "ndb_struct_ntc_overall", "ndb_struct_ntc_step",
    "ndb_struct_ntc_step_summary", "ndb_struct_ntc_step_parameters",
    "ndb_struct_sugar_step_parameters",
    # T9
    "pdbx_validate_rmsd_bond", "pdbx_validate_rmsd_angle",
]


# ══════════════════════════════════════════════════════════════════════════════
#  CIF PARSING  (ported verbatim from original loaders)
# ══════════════════════════════════════════════════════════════════════════════

# Reading the CIF text is gemmi's job; the loaders below only pick values.
# A broken file (e.g. a loop row with too few values) raises, so it is not loaded.
@lru_cache(maxsize=1)
def _block(text: str) -> cif.Block:
    if not re.search(r"^data_", text, re.MULTILINE):
        text = "data_fragment\n" + text
    return cif.read_string(text)[0]


def _value(raw: str):
    if cif.is_null(raw):
        return None
    return cif.as_string(raw).strip()


def _flat(v):
    return None if v is None else re.sub(r"\s+", " ", v).strip()


# Every item written as "_name value" (not in a loop), names lowercased.
def _parse_single_values(text: str) -> dict:
    return {item.pair[0].lower(): _flat(_value(item.pair[1]))
            for item in _block(text) if item.pair is not None}


# Rows of one category, loop or not, as {column: value}.
def _parse_loop(text: str, category: str) -> list:
    table = _block(text).find_mmcif_category(f"_{category}.")
    if not table:
        return []
    cols = [t[table.prefix_length:].lower() for t in table.tags]
    clean = _value if table.loop is not None else (lambda raw: _flat(_value(raw)))
    return [{c: clean(row[i]) for i, c in enumerate(cols)} for row in table]


def _get_mat(sv, prefix, row, col):
    v = sv.get(f"_{prefix}[{row}][{col}]")
    return v if v is not None else sv.get(f"_{prefix}_{row}_{col}")

def _get_vec(sv, prefix, idx):
    v = sv.get(f"_{prefix}[{idx}]")
    return v if v is not None else sv.get(f"_{prefix}_{idx}")

def _int(v):
    if v is None: return None
    try:    return int(str(v).strip().split(".")[0])
    except: return None

def _float(v):
    if v is None: return None
    try:    return float(str(v).strip())
    except: return None

def _date(v):
    if not v: return None
    try:
        p = v.strip().split("-")
        return date(int(p[0]), int(p[1]), int(p[2]))
    except: return None


# ══════════════════════════════════════════════════════════════════════════════
#  DATABASE HELPERS
# ══════════════════════════════════════════════════════════════════════════════

def _sp(cur, name):  cur.execute(f"SAVEPOINT {name}")
def _rb(cur, name):  cur.execute(f"ROLLBACK TO SAVEPOINT {name}")
def _rel(cur, name): cur.execute(f"RELEASE SAVEPOINT {name}")

def _count(cur, tbl, entry_id):
    cur.execute(f"SELECT COUNT(*) FROM {tbl} WHERE entry_id=%s", (entry_id,))
    return cur.fetchone()[0]

def _many(cur, sql, rows):
    if not rows: return 0
    cur.executemany(sql, rows)
    return len(rows)

def run_table(cur, name, fn, *args):
    _sp(cur, name)
    try:
        n = fn(*args); _rel(cur, name); return n or 0
    except psycopg.Error as e:
        _rb(cur, name)
        log.warning("    ⚠  %-38s skipped (PG): %s", name, str(e).split('\n')[0])
        SKIPS.append((name, str(e).split('\n')[0]))
        return 0
    except Exception as e:
        _rb(cur, name)
        log.warning("    ⚠  %-38s skipped: %s", name, e)
        SKIPS.append((name, str(e).split('\n')[0]))
        return 0


# ══════════════════════════════════════════════════════════════════════════════
#  TIER 1
# ══════════════════════════════════════════════════════════════════════════════

def load_entry(cur, eid):
    cur.execute("INSERT INTO entry (id) VALUES (%s) ON CONFLICT DO NOTHING", (eid,))
    return 1

def load_pdbx_database_status(cur, eid, sv):
    g = lambda k: sv.get(f"_pdbx_database_status.{k}")
    cur.execute("""
        INSERT INTO pdbx_database_status
          (entry_id,status_code,recvd_initial_deposition_date,
           deposit_site,process_site,status_code_sf,pdb_format_compatible)
        VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        (eid, g("status_code"), _date(g("recvd_initial_deposition_date")),
         g("deposit_site"), g("process_site"),
         g("status_code_sf"), g("pdb_format_compatible")))
    return 1

def load_struct(cur, eid, sv):
    cur.execute(
        "INSERT INTO struct (entry_id,title) VALUES (%s,%s) ON CONFLICT DO NOTHING",
        (eid, sv.get("_struct.title")))
    return 1

def load_citation(cur, eid, text, sv):
    sql = """INSERT INTO citation
      (id,entry_id,title,journal_abbrev,journal_volume,page_first,page_last,
       year,journal_id_ASTM,country,journal_id_ISSN,journal_id_CSD,
       book_publisher,pdbx_database_id_PubMed,pdbx_database_id_DOI)
      VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING"""
    rp = _parse_loop(text, "citation") or [{}]
    rows = [(r.get("id") or "primary", eid,
             r.get("title"), r.get("journal_abbrev"), r.get("journal_volume"),
             r.get("page_first"), r.get("page_last"), _int(r.get("year")),
             r.get("journal_id_astm"), r.get("country"),
             r.get("journal_id_issn"), r.get("journal_id_csd"),
             r.get("book_publisher"),
             _int(r.get("pdbx_database_id_pubmed")),
             r.get("pdbx_database_id_doi")) for r in rp]
    return _many(cur, sql, rows)

def load_citation_author(cur, eid, text):
    rp = _parse_loop(text, "citation_author")
    if not rp: return 0
    return _many(cur, """INSERT INTO citation_author
        (entry_id,citation_id,name,ordinal,identifier_ORCID)
        VALUES (%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(eid, r.get("citation_id") or "primary",
          r.get("name"), _int(r.get("ordinal")), r.get("identifier_orcid"))
         for r in rp])


# ══════════════════════════════════════════════════════════════════════════════
#  TIER 2
# ══════════════════════════════════════════════════════════════════════════════

def load_entity(cur, eid, text, sv):
    rp = _parse_loop(text, "entity")
    if not rp:
        log.warning("    entity: no data for %s", eid); return 0
    return _many(cur, """INSERT INTO entity
        (id,entry_id,type,pdbx_description,formula_weight,pdbx_number_of_molecules)
        VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(r.get("id"), eid, r.get("type"), r.get("pdbx_description"),
          _float(r.get("formula_weight")), _int(r.get("pdbx_number_of_molecules")))
         for r in rp])

def load_entity_poly(cur, eid, text, sv):
    rp = _parse_loop(text, "entity_poly")
    if not rp: return 0
    return _many(cur, """INSERT INTO entity_poly
        (entity_id,entry_id,type,pdbx_seq_one_letter_code_can)
        VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(r.get("entity_id"), eid, r.get("type"),
          r.get("pdbx_seq_one_letter_code_can")) for r in rp])

def load_entity_poly_seq(cur, eid, text):
    rp = _parse_loop(text, "entity_poly_seq")
    if not rp: return 0
    return _many(cur, """INSERT INTO entity_poly_seq
        (entity_id,entry_id,num,mon_id,hetero) VALUES (%s,%s,%s,%s,%s)""",
        [(r.get("entity_id"), eid, _int(r.get("num")),
          r.get("mon_id"), r.get("hetero")) for r in rp])

def _taxid(v):
    t = _int(v)
    return t if t and t > 0 else None

# Organism names with no taxonomy number in older files, and their one NCBI number (migration 032).
KNOWN_TAXIDS = {name: int(t) for name, t in re.findall(
    r"\('([a-z0-9 ]+)', (\d+)\)", (Path(__file__).parent / "migrations" / "032_taxid_from_organism_name.sql").read_text())}

def _taxid_named(v, name):
    return _taxid(v) or KNOWN_TAXIDS.get((name or "").strip().lower())

def _src_id(r):
    return _int(r.get("pdbx_src_id")) or 1

def load_entity_src_gen(cur, eid, text):
    rp = _parse_loop(text, "entity_src_gen")
    if not rp: return 0
    return _many(cur, """INSERT INTO entity_src_gen
        (entity_id,entry_id,pdbx_src_id,gene_src_common_name,
         pdbx_gene_src_scientific_name,pdbx_gene_src_ncbi_taxonomy_id,
         pdbx_gene_src_gene,gene_src_strain,
         pdbx_host_org_scientific_name,pdbx_host_org_ncbi_taxonomy_id,
         pdbx_beg_seq_num,pdbx_end_seq_num)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        [(r.get("entity_id"), eid, _src_id(r), r.get("gene_src_common_name"),
          r.get("pdbx_gene_src_scientific_name"),
          _taxid_named(r.get("pdbx_gene_src_ncbi_taxonomy_id"), r.get("pdbx_gene_src_scientific_name")),
          r.get("pdbx_gene_src_gene"), r.get("gene_src_strain"),
          r.get("pdbx_host_org_scientific_name"),
          _taxid(r.get("pdbx_host_org_ncbi_taxonomy_id")),
          _int(r.get("pdbx_beg_seq_num")), _int(r.get("pdbx_end_seq_num"))) for r in rp])

def load_entity_src_nat(cur, eid, text):
    rp = _parse_loop(text, "entity_src_nat")
    if not rp: return 0
    return _many(cur, """INSERT INTO entity_src_nat
        (entity_id,entry_id,pdbx_src_id,pdbx_organism_scientific,pdbx_ncbi_taxonomy_id,
         common_name,strain,pdbx_cell_line,details,pdbx_beg_seq_num,pdbx_end_seq_num)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        [(r.get("entity_id"), eid, _src_id(r), r.get("pdbx_organism_scientific"),
          _taxid_named(r.get("pdbx_ncbi_taxonomy_id"), r.get("pdbx_organism_scientific")), r.get("common_name"), r.get("strain"),
          r.get("pdbx_cell_line"), r.get("details"),
          _int(r.get("pdbx_beg_seq_num")), _int(r.get("pdbx_end_seq_num"))) for r in rp])

def load_pdbx_entity_src_syn(cur, eid, text):
    rp = _parse_loop(text, "pdbx_entity_src_syn")
    if not rp: return 0
    return _many(cur, """INSERT INTO pdbx_entity_src_syn
        (entity_id,entry_id,pdbx_src_id,organism_scientific,ncbi_taxonomy_id,
         organism_common_name,details,pdbx_beg_seq_num,pdbx_end_seq_num)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        [(r.get("entity_id"), eid, _src_id(r), r.get("organism_scientific"),
          _taxid_named(r.get("ncbi_taxonomy_id"), r.get("organism_scientific")), r.get("organism_common_name"), r.get("details"),
          _int(r.get("pdbx_beg_seq_num")), _int(r.get("pdbx_end_seq_num"))) for r in rp])

def load_pdbx_entity_nonpoly(cur, eid, text):
    rp = _parse_loop(text, "pdbx_entity_nonpoly")
    if not rp: return 0
    return _many(cur, """INSERT INTO pdbx_entity_nonpoly
        (entity_id,entry_id,name,comp_id) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(r.get("entity_id"), eid, r.get("name"), r.get("comp_id")) for r in rp])


# ══════════════════════════════════════════════════════════════════════════════
#  TIER 3
# ══════════════════════════════════════════════════════════════════════════════

def load_struct_asym(cur, eid, text, sv):
    rp = _parse_loop(text, "struct_asym")
    if not rp:
        log.warning("    struct_asym: no data for %s", eid); return 0
    return _many(cur, """INSERT INTO struct_asym
        (id,entry_id,entity_id,details) VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(r.get("id"), eid, r.get("entity_id"), r.get("details")) for r in rp])

# ── Biological assemblies (migration 016). No ON CONFLICT: a repeated key is a malformed file.

def operator_ids(expr: str) -> list:
    """The operator ids an oper_expression names, in order.

    '1' -> ['1'];  '1,2' -> ['1','2'];  '(1-3)' -> ['1','2','3'];
    '(1-2)(3,P)' -> ['1','2','3','P'] (a product: every pair of the two).
    """
    expr = re.sub(r"\s", "", expr or "")
    groups = re.findall(r"\(([^()]*)\)", expr) if "(" in expr else [expr]
    if not expr or "".join(f"({g})" for g in groups) != expr and "(" in expr:
        raise ValueError(f"unreadable oper_expression {expr!r}")
    ids = []
    for g in groups:
        for part in g.split(","):
            m = re.fullmatch(r"(\d+)-(\d+)", part)
            if m:
                lo, hi = int(m[1]), int(m[2])
                if lo > hi:
                    raise ValueError(f"backwards range {part!r} in {expr!r}")
                ids += [str(i) for i in range(lo, hi + 1)]
            elif part:
                ids.append(part)
            else:
                raise ValueError(f"empty operator in {expr!r}")
    return ids

def load_pdbx_struct_assembly(cur, eid, text):
    rp = [r for r in _parse_loop(text, "pdbx_struct_assembly") if r.get("id")]
    return _many(cur, """INSERT INTO pdbx_struct_assembly
        (entry_id,id,details,method_details,oligomeric_details,oligomeric_count)
        VALUES (%s,%s,%s,%s,%s,%s)""",
        [(eid, r["id"], r.get("details"), r.get("method_details"),
          r.get("oligomeric_details"), _int(r.get("oligomeric_count"))) for r in rp])

def load_pdbx_struct_oper_list(cur, eid, text):
    rp = [r for r in _parse_loop(text, "pdbx_struct_oper_list") if r.get("id")]
    cells = [f"matrix[{i}][{j}]" for i in (1, 2, 3) for j in (1, 2, 3)] + \
            [f"vector[{i}]" for i in (1, 2, 3)]
    rows = []
    for r in rp:
        nums = [_float(r.get(c)) for c in cells]
        if None in nums:
            raise ValueError(f"operator {r['id']} has a missing or non-numeric "
                             f"{cells[nums.index(None)]}")
        rows.append((eid, r["id"], r.get("type"), r.get("name"),
                     r.get("symmetry_operation"), *nums))
    return _many(cur, """INSERT INTO pdbx_struct_oper_list
        (entry_id,id,type,name,symmetry_operation,
         matrix_1_1,matrix_1_2,matrix_1_3,matrix_2_1,matrix_2_2,matrix_2_3,
         matrix_3_1,matrix_3_2,matrix_3_3,vector_1,vector_2,vector_3)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""", rows)

def load_pdbx_struct_assembly_gen(cur, eid, text):
    """The generator rows and, with them, one row per chain they name.

    Both go in together, so an assembly never has a generator without its
    chains. An operator missing from oper_list rejects the whole category.
    """
    rp = _parse_loop(text, "pdbx_struct_assembly_gen")
    cur.execute("SELECT id FROM pdbx_struct_oper_list WHERE entry_id=%s", (eid,))
    known = {r[0] for r in cur.fetchall()}
    gens, chains = [], []
    for n, r in enumerate(rp, start=1):
        expr = re.sub(r"\s", "", r.get("oper_expression") or "")
        asyms = re.sub(r"\s", "", r.get("asym_id_list") or "")
        if not r.get("assembly_id") or not expr or not asyms:
            raise ValueError(f"generator row {n} is incomplete")
        missing = [o for o in operator_ids(expr) if o not in known]
        if missing:
            raise ValueError(f"generator row {n} names unknown operator(s) {missing}")
        gens.append((eid, n, r["assembly_id"], expr, asyms))
        chains += [(eid, n, a) for a in dict.fromkeys(asyms.split(","))]
    _many(cur, """INSERT INTO pdbx_struct_assembly_gen
        (entry_id,ordinal,assembly_id,oper_expression,asym_id_list)
        VALUES (%s,%s,%s,%s,%s)""", gens)
    _many(cur, """INSERT INTO pdbx_struct_assembly_gen_asym
        (entry_id,ordinal,asym_id) VALUES (%s,%s,%s)""", chains)
    return len(gens)

def load_pdbx_poly_seq_scheme(cur, eid, text):
    rp = _parse_loop(text, "pdbx_poly_seq_scheme")
    if not rp: return 0
    return _many(cur, """INSERT INTO pdbx_poly_seq_scheme
        (asym_id,entry_id,entity_id,seq_id,mon_id,ndb_seq_num,pdb_seq_num,
         auth_seq_num,pdb_mon_id,auth_mon_id,pdb_strand_id,pdb_ins_code,hetero)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        [(r.get("asym_id"), eid, r.get("entity_id"),
          _int(r.get("seq_id")), r.get("mon_id"),
          _int(r.get("ndb_seq_num")), _int(r.get("pdb_seq_num")),
          r.get("auth_seq_num"), r.get("pdb_mon_id"), r.get("auth_mon_id"),
          r.get("pdb_strand_id"), r.get("pdb_ins_code"), r.get("hetero"))
         for r in rp])

def load_struct_ref(cur, eid, text, sv):
    rp = _parse_loop(text, "struct_ref")
    if not rp: return 0
    return _many(cur, """INSERT INTO struct_ref
        (id,entry_id,entity_id,db_name,db_code,pdbx_db_accession)
        VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(r.get("id"), eid, r.get("entity_id"), r.get("db_name"),
          r.get("db_code"), r.get("pdbx_db_accession")) for r in rp])

def load_struct_ref_seq(cur, eid, text):
    rp = _parse_loop(text, "struct_ref_seq")
    if not rp: return 0
    return _many(cur, """INSERT INTO struct_ref_seq
        (align_id,entry_id,ref_id,pdbx_PDB_id_code,pdbx_strand_id,
         seq_align_beg,pdbx_seq_align_beg_ins_code,
         seq_align_end,pdbx_seq_align_end_ins_code,
         pdbx_db_accession,db_align_beg,pdbx_db_align_beg_ins_code,
         db_align_end,pdbx_db_align_end_ins_code,
         pdbx_auth_seq_align_beg,pdbx_auth_seq_align_end)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(r.get("align_id"), eid, r.get("ref_id"),
          r.get("pdbx_pdb_id_code"), r.get("pdbx_strand_id"),
          _int(r.get("seq_align_beg")), r.get("pdbx_seq_align_beg_ins_code"),
          _int(r.get("seq_align_end")), r.get("pdbx_seq_align_end_ins_code"),
          r.get("pdbx_db_accession"),
          _int(r.get("db_align_beg")), r.get("pdbx_db_align_beg_ins_code"),
          _int(r.get("db_align_end")), r.get("pdbx_db_align_end_ins_code"),
          r.get("pdbx_auth_seq_align_beg"), r.get("pdbx_auth_seq_align_end"))
         for r in rp])


# ══════════════════════════════════════════════════════════════════════════════
#  TIER 4
# ══════════════════════════════════════════════════════════════════════════════

def load_atom_site(cur, conn, eid, text):
    rp = _parse_loop(text, "atom_site")
    if not rp: return 0
    sql = """INSERT INTO atom_site
        (entry_id,group_PDB,type_symbol,label_atom_id,label_alt_id,
         label_comp_id,label_asym_id,label_entity_id,label_seq_id,
         Cartn_x,Cartn_y,Cartn_z,occupancy,B_iso_or_equiv,
         auth_seq_id,auth_asym_id,auth_comp_id,auth_atom_id,
         pdbx_PDB_model_num,pdbx_formal_charge,pdbx_PDB_ins_code)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)"""
    total, batch = 0, []
    for r in rp:
        batch.append((
            eid,
            r.get("group_pdb"), r.get("type_symbol"),
            r.get("label_atom_id"), r.get("label_alt_id"),
            r.get("label_comp_id"), r.get("label_asym_id"),
            r.get("label_entity_id"), _int(r.get("label_seq_id")),
            _float(r.get("cartn_x")), _float(r.get("cartn_y")), _float(r.get("cartn_z")),
            _float(r.get("occupancy")), _float(r.get("b_iso_or_equiv")),
            r.get("auth_seq_id"), r.get("auth_asym_id"),
            r.get("auth_comp_id"), r.get("auth_atom_id"),
            _int(r.get("pdbx_pdb_model_num")),
            _int(r.get("pdbx_formal_charge")),
            r.get("pdbx_pdb_ins_code"),
        ))
        # Sent in batches to keep memory flat; nothing is saved until the
        # whole entry is (mark_loaded), so no reader sees half the atoms.
        if len(batch) >= ATOM_BATCH:
            cur.executemany(sql, batch)
            total += len(batch)
            batch = []
    if batch:
        cur.executemany(sql, batch)
        total += len(batch)
    return total

def load_atom_sites(cur, eid, sv):
    mp = "atom_sites.fract_transf_matrix"
    vp = "atom_sites.fract_transf_vector"
    cur.execute("""INSERT INTO atom_sites
        (entry_id,
         fract_transf_matrix_1_1,fract_transf_matrix_1_2,fract_transf_matrix_1_3,
         fract_transf_matrix_2_1,fract_transf_matrix_2_2,fract_transf_matrix_2_3,
         fract_transf_matrix_3_1,fract_transf_matrix_3_2,fract_transf_matrix_3_3,
         fract_transf_vector_1,fract_transf_vector_2,fract_transf_vector_3)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        (eid,
         _float(_get_mat(sv, mp, 1, 1)), _float(_get_mat(sv, mp, 1, 2)), _float(_get_mat(sv, mp, 1, 3)),
         _float(_get_mat(sv, mp, 2, 1)), _float(_get_mat(sv, mp, 2, 2)), _float(_get_mat(sv, mp, 2, 3)),
         _float(_get_mat(sv, mp, 3, 1)), _float(_get_mat(sv, mp, 3, 2)), _float(_get_mat(sv, mp, 3, 3)),
         _float(_get_vec(sv, vp, 1)), _float(_get_vec(sv, vp, 2)), _float(_get_vec(sv, vp, 3))))
    return 1

def load_database_pdb_matrix(cur, eid, sv):
    mp = "database_pdb_matrix.origx"
    vp = "database_pdb_matrix.origx_vector"
    cur.execute("""INSERT INTO database_PDB_matrix
        (entry_id,
         origx_1_1,origx_1_2,origx_1_3,
         origx_2_1,origx_2_2,origx_2_3,
         origx_3_1,origx_3_2,origx_3_3,
         origx_vector_1,origx_vector_2,origx_vector_3)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        (eid,
         _float(_get_mat(sv, mp, 1, 1)), _float(_get_mat(sv, mp, 1, 2)), _float(_get_mat(sv, mp, 1, 3)),
         _float(_get_mat(sv, mp, 2, 1)), _float(_get_mat(sv, mp, 2, 2)), _float(_get_mat(sv, mp, 2, 3)),
         _float(_get_mat(sv, mp, 3, 1)), _float(_get_mat(sv, mp, 3, 2)), _float(_get_mat(sv, mp, 3, 3)),
         _float(_get_vec(sv, vp, 1)), _float(_get_vec(sv, vp, 2)), _float(_get_vec(sv, vp, 3))))
    return 1


# ══════════════════════════════════════════════════════════════════════════════
#  TIER 5
# ══════════════════════════════════════════════════════════════════════════════

def load_struct_conf_type(cur, text):
    rp = _parse_loop(text, "struct_conf")
    if not rp: return 0
    type_ids = {r.get("conf_type_id") for r in rp if r.get("conf_type_id")}
    if not type_ids: return 0
    cur.executemany(
        "INSERT INTO struct_conf_type (id) VALUES (%s) ON CONFLICT DO NOTHING",
        [(t,) for t in sorted(type_ids)])
    return len(type_ids)

def load_struct_conf(cur, eid, text):
    rp = _parse_loop(text, "struct_conf")
    if not rp: return 0
    return _many(cur, """INSERT INTO struct_conf
        (id,entry_id,conf_type_id,pdbx_PDB_helix_id,
         beg_label_comp_id,beg_label_asym_id,beg_label_seq_id,pdbx_beg_PDB_ins_code,
         end_label_comp_id,end_label_asym_id,end_label_seq_id,pdbx_end_PDB_ins_code,
         beg_auth_comp_id,beg_auth_asym_id,beg_auth_seq_id,
         end_auth_comp_id,end_auth_asym_id,end_auth_seq_id,
         pdbx_PDB_helix_class,details,pdbx_PDB_helix_length)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT DO NOTHING""",
        [(r.get("id"), eid, r.get("conf_type_id"), r.get("pdbx_pdb_helix_id"),
          r.get("beg_label_comp_id"), r.get("beg_label_asym_id"), _int(r.get("beg_label_seq_id")),
          r.get("pdbx_beg_pdb_ins_code"),
          r.get("end_label_comp_id"), r.get("end_label_asym_id"), _int(r.get("end_label_seq_id")),
          r.get("pdbx_end_pdb_ins_code"),
          r.get("beg_auth_comp_id"), r.get("beg_auth_asym_id"), r.get("beg_auth_seq_id"),
          r.get("end_auth_comp_id"), r.get("end_auth_asym_id"), r.get("end_auth_seq_id"),
          r.get("pdbx_pdb_helix_class"), r.get("details"), _int(r.get("pdbx_pdb_helix_length")))
         for r in rp])

def load_struct_sheet(cur, eid, text):
    rp = _parse_loop(text, "struct_sheet")
    if not rp: return 0
    return _many(cur, """INSERT INTO struct_sheet
        (id,entry_id,type,number_strands,details)
        VALUES (%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(r.get("id"), eid, r.get("type"),
          _int(r.get("number_strands")), r.get("details")) for r in rp])

def load_struct_sheet_order(cur, eid, text):
    rp = _parse_loop(text, "struct_sheet_order")
    if not rp: return 0
    # "offset" is reserved in PostgreSQL, so quoted.
    return _many(cur, """INSERT INTO struct_sheet_order
        (sheet_id,entry_id,range_id_1,range_id_2,"offset",sense)
        VALUES (%s,%s,%s,%s,%s,%s)""",
        [(r.get("sheet_id"), eid,
          r.get("range_id_1"), r.get("range_id_2"),
          r.get("offset"), r.get("sense")) for r in rp])

def load_struct_sheet_range(cur, eid, text):
    rp = _parse_loop(text, "struct_sheet_range")
    if not rp: return 0
    return _many(cur, """INSERT INTO struct_sheet_range
        (id,sheet_id,entry_id,
         beg_label_comp_id,beg_label_asym_id,beg_label_seq_id,pdbx_beg_PDB_ins_code,
         end_label_comp_id,end_label_asym_id,end_label_seq_id,pdbx_end_PDB_ins_code,
         beg_auth_comp_id,beg_auth_asym_id,beg_auth_seq_id,
         end_auth_comp_id,end_auth_asym_id,end_auth_seq_id)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(r.get("id"), r.get("sheet_id"), eid,
          r.get("beg_label_comp_id"), r.get("beg_label_asym_id"), _int(r.get("beg_label_seq_id")),
          r.get("pdbx_beg_pdb_ins_code"),
          r.get("end_label_comp_id"), r.get("end_label_asym_id"), _int(r.get("end_label_seq_id")),
          r.get("pdbx_end_pdb_ins_code"),
          r.get("beg_auth_comp_id"), r.get("beg_auth_asym_id"), r.get("beg_auth_seq_id"),
          r.get("end_auth_comp_id"), r.get("end_auth_asym_id"), r.get("end_auth_seq_id"))
         for r in rp])

def load_pdbx_struct_sheet_hbond(cur, eid, text):
    rp = _parse_loop(text, "pdbx_struct_sheet_hbond")
    if not rp: return 0
    return _many(cur, """INSERT INTO pdbx_struct_sheet_hbond
        (sheet_id,entry_id,range_id_1,range_id_2,
         range_1_label_atom_id,range_1_label_comp_id,range_1_label_asym_id,range_1_label_seq_id,
         range_1_PDB_ins_code,range_1_auth_atom_id,range_1_auth_comp_id,
         range_1_auth_asym_id,range_1_auth_seq_id,
         range_2_label_atom_id,range_2_label_comp_id,range_2_label_asym_id,range_2_label_seq_id,
         range_2_PDB_ins_code,range_2_auth_atom_id,range_2_auth_comp_id,
         range_2_auth_asym_id,range_2_auth_seq_id)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        [(r.get("sheet_id"), eid, r.get("range_id_1"), r.get("range_id_2"),
          r.get("range_1_label_atom_id"), r.get("range_1_label_comp_id"),
          r.get("range_1_label_asym_id"), _int(r.get("range_1_label_seq_id")),
          r.get("range_1_pdb_ins_code"),
          r.get("range_1_auth_atom_id"), r.get("range_1_auth_comp_id"),
          r.get("range_1_auth_asym_id"), r.get("range_1_auth_seq_id"),
          r.get("range_2_label_atom_id"), r.get("range_2_label_comp_id"),
          r.get("range_2_label_asym_id"), _int(r.get("range_2_label_seq_id")),
          r.get("range_2_pdb_ins_code"),
          r.get("range_2_auth_atom_id"), r.get("range_2_auth_comp_id"),
          r.get("range_2_auth_asym_id"), r.get("range_2_auth_seq_id"))
         for r in rp])


# ══════════════════════════════════════════════════════════════════════════════
#  TIER 6
# ══════════════════════════════════════════════════════════════════════════════

def load_exptl(cur, eid, text, sv):
    # Every row: 1OLN is SOLUTION NMR and THEORETICAL MODEL (migration 019).
    rows = _parse_loop(text, "exptl") or [{}]
    for n, r in enumerate(rows, 1):
        cur.execute("""INSERT INTO exptl (entry_id,method,crystals_number,ordinal)
            VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
            (eid, r.get("method"), _int(r.get("crystals_number")), n))
    return len(rows)

def load_cell(cur, eid, text, sv):
    r = (_parse_loop(text, "cell") or [{}])[0]
    la,lb,lc = r.get("length_a"),r.get("length_b"),r.get("length_c")
    aa,ab,ag = r.get("angle_alpha"),r.get("angle_beta"),r.get("angle_gamma")
    z = r.get("z_pdb")
    cur.execute("""INSERT INTO cell
        (entry_id,length_a,length_b,length_c,angle_alpha,angle_beta,angle_gamma,Z_PDB)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        (eid, _float(la),_float(lb),_float(lc),_float(aa),_float(ab),_float(ag),_int(z)))
    return 1

def load_symmetry(cur, eid, sv):
    hm  = sv.get("_symmetry.space_group_name_h-m")
    itn = _int(sv.get("_symmetry.int_tables_number"))
    cur.execute("""INSERT INTO symmetry
        (entry_id,space_group_name_H_M,Int_Tables_number)
        VALUES (%s,%s,%s) ON CONFLICT DO NOTHING""", (eid, hm, itn))
    return 1

def load_reflns(cur, eid, text, sv):
    """Every row: joint X-ray + neutron entries (7JY2) have one per method (migration 033)."""
    rows = _parse_loop(text, "reflns") or [{}]
    return _many(cur, """INSERT INTO reflns
        (entry_id,ordinal,observed_criterion_sigma_I,observed_criterion_sigma_F,
         d_resolution_low,d_resolution_high,number_obs,number_all,percent_possible_obs)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(eid, i, _float(r.get("observed_criterion_sigma_i")), _float(r.get("observed_criterion_sigma_f")),
          _float(r.get("d_resolution_low")), _float(r.get("d_resolution_high")),
          _int(r.get("number_obs")), _int(r.get("number_all")), _float(r.get("percent_possible_obs")))
         for i, r in enumerate(rows, 1)])

def load_diffrn(cur, eid, text, sv):
    rp = [r for r in _parse_loop(text, "diffrn") if r.get("id")]
    if not rp: return 0
    return _many(cur, """INSERT INTO diffrn
        (id,entry_id,ambient_temp) VALUES (%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(r.get("id"), eid, _float(r.get("ambient_temp"))) for r in rp])

def load_em_3d_reconstruction(cur, eid, text):
    """EM map resolution. Not in refine or reflns for most EM entries (migration 015).

    No ON CONFLICT: a repeated key would mean a malformed file, and it should
    fail loudly in its savepoint rather than drop a row unseen.
    """
    rp = [r for r in _parse_loop(text, "em_3d_reconstruction")
          if r.get("id") and r.get("image_processing_id")]
    return _many(cur, """INSERT INTO em_3d_reconstruction
        (entry_id,id,image_processing_id,resolution,resolution_method,num_particles,symmetry_type)
        VALUES (%s,%s,%s,%s,%s,%s,%s)""",
        [(eid, r["id"], r["image_processing_id"], _float(r.get("resolution")),
          r.get("resolution_method"), _int(r.get("num_particles")), r.get("symmetry_type"))
         for r in rp])

def load_refine(cur, eid, text, sv):
    """Every row, each tagged with its method in pdbx_refine_id (migration 033)."""
    return _many(cur, REFINE_INSERT, [_refine_row(eid, i, r) for i, r in
                                      enumerate(_parse_loop(text, "refine") or [{}], 1)])

REFINE_INSERT = """INSERT INTO refine
        (entry_id,ordinal,pdbx_refine_id,
         ls_number_reflns_obs,ls_number_reflns_all,
         pdbx_ls_sigma_I,pdbx_ls_sigma_F,
         ls_d_res_low,ls_d_res_high,ls_percent_reflns_obs,
         ls_R_factor_obs,ls_R_factor_all,ls_R_factor_R_work,ls_R_factor_R_free,
         ls_percent_reflns_R_free,ls_number_reflns_R_free,
         solvent_model_details,pdbx_solvent_vdw_probe_radii,pdbx_solvent_shrinkage_radii,
         pdbx_starting_model,pdbx_method_to_determine_struct,
         pdbx_stereochemistry_target_values,pdbx_R_Free_selection_details,
         overall_SU_ML,pdbx_overall_phase_error,pdbx_diffrn_id)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT DO NOTHING"""

def _refine_row(eid, i, r):
    g = r.get
    gf = lambda k: _float(g(k))
    gi = lambda k: _int(g(k))
    return (eid, i, g("pdbx_refine_id"),
         gi("ls_number_reflns_obs"), gi("ls_number_reflns_all"),
         gf("pdbx_ls_sigma_i"), gf("pdbx_ls_sigma_f"),
         gf("ls_d_res_low"), gf("ls_d_res_high"), gf("ls_percent_reflns_obs"),
         gf("ls_r_factor_obs"), gf("ls_r_factor_all"),
         gf("ls_r_factor_r_work"), gf("ls_r_factor_r_free"),
         gf("ls_percent_reflns_r_free"), gi("ls_number_reflns_r_free"),
         g("solvent_model_details"),
         gf("pdbx_solvent_vdw_probe_radii"), gf("pdbx_solvent_shrinkage_radii"),
         g("pdbx_starting_model"), g("pdbx_method_to_determine_struct"),
         g("pdbx_stereochemistry_target_values"), g("pdbx_r_free_selection_details"),
         gf("overall_su_ml"), gf("pdbx_overall_phase_error"), g("pdbx_diffrn_id"))


# ══════════════════════════════════════════════════════════════════════════════
#  TIER 7
# ══════════════════════════════════════════════════════════════════════════════

def load_chem_comp(cur, text):
    rp = _parse_loop(text, "chem_comp")
    if not rp: return 0
    return _many(cur, """INSERT INTO chem_comp
        (id,type,mon_nstd_flag,name,pdbx_synonyms,formula,formula_weight)
        VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(r.get("id"), r.get("type"), r.get("mon_nstd_flag"),
          r.get("name"), r.get("pdbx_synonyms"), r.get("formula"),
          _float(r.get("formula_weight"))) for r in rp])


# The parents migrations 014 (from the 1,489 files) and 031 (from NAKB) set.
# Their UPDATEs only reached rows already loaded, so a fresh database gets them from here.
KNOWN_PARENTS = {code: par for name in ("014_parent_base_of_modified_residues.sql",
                                         "031_parent_bases_nakb.sql")
                 for code, par in re.findall(r"\('([^']+)', '([^']+)'\)",
                     (Path(__file__).parent / "migrations" / name).read_text())}


# A modified residue's parent (5MC → C), so its pairs count as Watson–Crick.
# The file's own pdbx_struct_mod_residue first, then the known list.
def load_parent_bases(cur, text):
    parents = {}
    for r in _parse_loop(text, "pdbx_struct_mod_residue"):
        if r.get("label_comp_id") and r.get("parent_comp_id"):
            parents.setdefault(r["label_comp_id"], r["parent_comp_id"])
    for r in _parse_loop(text, "chem_comp"):
        if r.get("id") in KNOWN_PARENTS:
            parents.setdefault(r["id"], KNOWN_PARENTS[r["id"]])
    rows = list(parents.items())
    if not rows: return 0
    # A DNA or RNA residue with a parent is modified, also with no flag in the file (031).
    return _many(cur, """UPDATE chem_comp SET parent_comp_id = %s,
            mon_nstd_flag = CASE WHEN coalesce(mon_nstd_flag, '') NOT IN ('n', 'y')
                                  AND type ~* '(DNA|RNA) linking' THEN 'n' ELSE mon_nstd_flag END
        WHERE id = %s AND parent_comp_id IS NULL""", [(par, code) for code, par in rows])


# ══════════════════════════════════════════════════════════════════════════════
#  TIER 8
# ══════════════════════════════════════════════════════════════════════════════

def load_ndb_struct_ntc_overall(cur, eid, sv):
    g = lambda k: sv.get(f"_ndb_struct_ntc_overall.{k}")
    if g("num_steps") is None and g("confal_score") is None: return 0
    cur.execute("""INSERT INTO ndb_struct_ntc_overall
        (entry_id,confal_score,confal_percentile,ntc_version,cana_version,
         num_steps,num_classified,num_unclassified,num_unclassified_rmsd_close)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        (eid, _float(g("confal_score")), _int(g("confal_percentile")),
         g("ntc_version"), g("cana_version"),
         _int(g("num_steps")), _int(g("num_classified")),
         _int(g("num_unclassified")), _int(g("num_unclassified_rmsd_close"))))
    return 1

def load_ndb_struct_ntc_step(cur, eid, text):
    rp = _parse_loop(text, "ndb_struct_ntc_step")
    if not rp: return 0
    return _many(cur, """INSERT INTO ndb_struct_ntc_step
        (id,entry_id,name,PDB_model_number,
         label_entity_id_1,label_asym_id_1,label_seq_id_1,label_comp_id_1,label_alt_id_1,
         label_entity_id_2,label_asym_id_2,label_seq_id_2,label_comp_id_2,label_alt_id_2,
         auth_asym_id_1,auth_seq_id_1,auth_asym_id_2,auth_seq_id_2,
         PDB_ins_code_1,PDB_ins_code_2)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT DO NOTHING""",
        [(_int(r.get("id")), eid, r.get("name"), _int(r.get("pdb_model_number")),
          r.get("label_entity_id_1"), r.get("label_asym_id_1"), _int(r.get("label_seq_id_1")),
          r.get("label_comp_id_1"), r.get("label_alt_id_1"),
          r.get("label_entity_id_2"), r.get("label_asym_id_2"), _int(r.get("label_seq_id_2")),
          r.get("label_comp_id_2"), r.get("label_alt_id_2"),
          r.get("auth_asym_id_1"), r.get("auth_seq_id_1"),
          r.get("auth_asym_id_2"), r.get("auth_seq_id_2"),
          r.get("pdb_ins_code_1"), r.get("pdb_ins_code_2")) for r in rp])

def load_ndb_struct_ntc_step_summary(cur, eid, text):
    rp = _parse_loop(text, "ndb_struct_ntc_step_summary")
    if not rp: return 0
    return _many(cur, """INSERT INTO ndb_struct_ntc_step_summary
        (step_id,entry_id,assigned_CANA,assigned_NtC,confal_score,
         euclidean_distance_NtC_ideal,cartesian_rmsd_closest_NtC_representative,
         closest_CANA,closest_NtC,closest_step_golden)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(_int(r.get("step_id")), eid,
          r.get("assigned_cana"), r.get("assigned_ntc"),
          _float(r.get("confal_score")),
          _float(r.get("euclidean_distance_ntc_ideal")),
          _float(r.get("cartesian_rmsd_closest_ntc_representative")),
          r.get("closest_cana"), r.get("closest_ntc"),
          r.get("closest_step_golden")) for r in rp])

def load_ndb_struct_ntc_step_parameters(cur, eid, text):
    rp = _parse_loop(text, "ndb_struct_ntc_step_parameters")
    if not rp: return 0
    f = _float
    sql = """INSERT INTO ndb_struct_ntc_step_parameters
        (step_id,entry_id,
         tor_delta_1,tor_epsilon_1,tor_zeta_1,tor_alpha_2,tor_beta_2,tor_gamma_2,tor_delta_2,
         tor_chi_1,tor_chi_2,dist_NN,dist_CC,tor_NCCN,
         diff_tor_delta_1,diff_tor_epsilon_1,diff_tor_zeta_1,
         diff_tor_alpha_2,diff_tor_beta_2,diff_tor_gamma_2,diff_tor_delta_2,
         diff_tor_chi_1,diff_tor_chi_2,diff_dist_NN,diff_dist_CC,diff_tor_NCCN,
         confal_tor_delta_1,confal_tor_epsilon_1,confal_tor_zeta_1,
         confal_tor_alpha_2,confal_tor_beta_2,confal_tor_gamma_2,confal_tor_delta_2,
         confal_tor_chi_1,confal_tor_chi_2,confal_dist_NN,confal_dist_CC,confal_tor_NCCN,
         details)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,
                %s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT DO NOTHING"""
    rows = [
        (_int(r.get("step_id")), eid,
         f(r.get("tor_delta_1")),    f(r.get("tor_epsilon_1")), f(r.get("tor_zeta_1")),
         f(r.get("tor_alpha_2")),    f(r.get("tor_beta_2")),    f(r.get("tor_gamma_2")),
         f(r.get("tor_delta_2")),    f(r.get("tor_chi_1")),     f(r.get("tor_chi_2")),
         f(r.get("dist_nn")),        f(r.get("dist_cc")),       f(r.get("tor_nccn")),
         f(r.get("diff_tor_delta_1")),   f(r.get("diff_tor_epsilon_1")), f(r.get("diff_tor_zeta_1")),
         f(r.get("diff_tor_alpha_2")),   f(r.get("diff_tor_beta_2")),    f(r.get("diff_tor_gamma_2")),
         f(r.get("diff_tor_delta_2")),
         f(r.get("diff_tor_chi_1")),     f(r.get("diff_tor_chi_2")),
         f(r.get("diff_dist_nn")),       f(r.get("diff_dist_cc")),       f(r.get("diff_tor_nccn")),
         f(r.get("confal_tor_delta_1")), f(r.get("confal_tor_epsilon_1")), f(r.get("confal_tor_zeta_1")),
         f(r.get("confal_tor_alpha_2")), f(r.get("confal_tor_beta_2")),    f(r.get("confal_tor_gamma_2")),
         f(r.get("confal_tor_delta_2")),
         f(r.get("confal_tor_chi_1")),   f(r.get("confal_tor_chi_2")),
         f(r.get("confal_dist_nn")),     f(r.get("confal_dist_cc")),     f(r.get("confal_tor_nccn")),
         r.get("details"))
        for r in rp
    ]
    return _many(cur, sql, rows)

def load_ndb_struct_sugar_step_parameters(cur, eid, text):
    rp = _parse_loop(text, "ndb_struct_sugar_step_parameters")
    if not rp: return 0
    f = _float
    return _many(cur, """INSERT INTO ndb_struct_sugar_step_parameters
        (step_id,entry_id,P_1,tau_1,Pn_1,P_2,tau_2,Pn_2,
         nu_1_1,nu_1_2,nu_1_3,nu_1_4,nu_1_5,
         nu_2_1,nu_2_2,nu_2_3,nu_2_4,nu_2_5,
         diff_nu_1_1,diff_nu_1_2,diff_nu_1_3,diff_nu_1_4,diff_nu_1_5,
         diff_nu_2_1,diff_nu_2_2,diff_nu_2_3,diff_nu_2_4,diff_nu_2_5)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,
                %s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
        [(_int(r.get("step_id")), eid,
          f(r.get("p_1")),   f(r.get("tau_1")), r.get("pn_1"),
          f(r.get("p_2")),   f(r.get("tau_2")), r.get("pn_2"),
          f(r.get("nu_1_1")),f(r.get("nu_1_2")),f(r.get("nu_1_3")),
          f(r.get("nu_1_4")),f(r.get("nu_1_5")),
          f(r.get("nu_2_1")),f(r.get("nu_2_2")),f(r.get("nu_2_3")),
          f(r.get("nu_2_4")),f(r.get("nu_2_5")),
          f(r.get("diff_nu_1_1")),f(r.get("diff_nu_1_2")),f(r.get("diff_nu_1_3")),
          f(r.get("diff_nu_1_4")),f(r.get("diff_nu_1_5")),
          f(r.get("diff_nu_2_1")),f(r.get("diff_nu_2_2")),f(r.get("diff_nu_2_3")),
          f(r.get("diff_nu_2_4")),f(r.get("diff_nu_2_5"))) for r in rp])

# ══════════════════════════════════════════════════════════════════════════════
#  TIER 9
# ══════════════════════════════════════════════════════════════════════════════

def load_pdbx_validate_rmsd_bond(cur, eid, text):
    rp = _parse_loop(text, "pdbx_validate_rmsd_bond")
    if not rp: return 0
    return _many(cur, """INSERT INTO pdbx_validate_rmsd_bond
        (entry_id,PDB_model_num,
         auth_atom_id_1,auth_asym_id_1,auth_comp_id_1,auth_seq_id_1,PDB_ins_code_1,label_alt_id_1,
         auth_atom_id_2,auth_asym_id_2,auth_comp_id_2,auth_seq_id_2,PDB_ins_code_2,label_alt_id_2,
         bond_value,bond_target_value,bond_deviation,bond_standard_deviation,linker_flag)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        [(eid, _int(r.get("pdb_model_num")),
          r.get("auth_atom_id_1"), r.get("auth_asym_id_1"), r.get("auth_comp_id_1"),
          r.get("auth_seq_id_1"), r.get("pdb_ins_code_1"), r.get("label_alt_id_1"),
          r.get("auth_atom_id_2"), r.get("auth_asym_id_2"), r.get("auth_comp_id_2"),
          r.get("auth_seq_id_2"), r.get("pdb_ins_code_2"), r.get("label_alt_id_2"),
          _float(r.get("bond_value")), _float(r.get("bond_target_value")),
          _float(r.get("bond_deviation")), _float(r.get("bond_standard_deviation")),
          r.get("linker_flag")) for r in rp])

def load_pdbx_validate_rmsd_angle(cur, eid, text):
    rp = _parse_loop(text, "pdbx_validate_rmsd_angle")
    if not rp: return 0
    return _many(cur, """INSERT INTO pdbx_validate_rmsd_angle
        (entry_id,PDB_model_num,
         auth_atom_id_1,auth_asym_id_1,auth_comp_id_1,auth_seq_id_1,PDB_ins_code_1,label_alt_id_1,
         auth_atom_id_2,auth_asym_id_2,auth_comp_id_2,auth_seq_id_2,PDB_ins_code_2,label_alt_id_2,
         auth_atom_id_3,auth_asym_id_3,auth_comp_id_3,auth_seq_id_3,PDB_ins_code_3,label_alt_id_3,
         angle_value,angle_target_value,angle_deviation,angle_standard_deviation,linker_flag)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        [(eid, _int(r.get("pdb_model_num")),
          r.get("auth_atom_id_1"), r.get("auth_asym_id_1"), r.get("auth_comp_id_1"),
          r.get("auth_seq_id_1"), r.get("pdb_ins_code_1"), r.get("label_alt_id_1"),
          r.get("auth_atom_id_2"), r.get("auth_asym_id_2"), r.get("auth_comp_id_2"),
          r.get("auth_seq_id_2"), r.get("pdb_ins_code_2"), r.get("label_alt_id_2"),
          r.get("auth_atom_id_3"), r.get("auth_asym_id_3"), r.get("auth_comp_id_3"),
          r.get("auth_seq_id_3"), r.get("pdb_ins_code_3"), r.get("label_alt_id_3"),
          _float(r.get("angle_value")), _float(r.get("angle_target_value")),
          _float(r.get("angle_deviation")), _float(r.get("angle_standard_deviation")),
          r.get("linker_flag")) for r in rp])


# ══════════════════════════════════════════════════════════════════════════════
#  MAIN FILE PROCESSOR
# ══════════════════════════════════════════════════════════════════════════════

def process_cif(cur, conn, filepath: str, text: str = None) -> dict:
    if text is None:
        text = Path(filepath).read_text(encoding="utf-8", errors="replace")
    m = re.search(r"^data_(\S+)", text, re.MULTILINE)
    if not m:
        log.warning("  No data_ block: %s", filepath); return {}

    eid = m.group(1).strip()
    log.info("  %-12s  %s", eid, os.path.basename(filepath))
    sv = _parse_single_values(text)
    S  = {}

    # T1
    _sp(cur, "root")
    try:
        load_entry(cur, eid); _rel(cur, "root"); S["entry"] = 1
    except psycopg.Error as e:
        _rb(cur, "root")
        log.error("  Cannot insert entry %s — skipping: %s", eid, e); return {}

    S["pdbx_database_status"] = run_table(cur, "pdbx_database_status", load_pdbx_database_status, cur, eid, sv)
    S["struct"]                = run_table(cur, "struct",                load_struct,                cur, eid, sv)
    S["citation"]              = run_table(cur, "citation",              load_citation,              cur, eid, text, sv)
    S["citation_author"]       = run_table(cur, "citation_author",       load_citation_author,       cur, eid, text)

    # T2
    S["entity"] = run_table(cur, "entity", load_entity, cur, eid, text, sv)
    if _count(cur, "entity", eid) == 0:
        log.warning("    entity absent — skipping T2/T3/T4 dependents")
        for t in ["entity_poly","entity_poly_seq","entity_src_gen","entity_src_nat",
                  "pdbx_entity_src_syn","pdbx_entity_nonpoly",
                  "struct_asym","pdbx_poly_seq_scheme","struct_ref","struct_ref_seq","atom_site"]:
            S[t] = 0
        S["atom_sites"]         = run_table(cur, "atom_sites",         load_atom_sites,         cur, eid, sv)
        S["database_pdb_matrix"]= run_table(cur, "database_pdb_matrix",load_database_pdb_matrix,cur, eid, sv)
        return S

    S["entity_poly"]         = run_table(cur, "entity_poly",         load_entity_poly,         cur, eid, text, sv)
    S["entity_poly_seq"]     = run_table(cur, "entity_poly_seq",     load_entity_poly_seq,     cur, eid, text)
    S["entity_src_gen"]      = run_table(cur, "entity_src_gen",      load_entity_src_gen,      cur, eid, text)
    S["entity_src_nat"]      = run_table(cur, "entity_src_nat",      load_entity_src_nat,      cur, eid, text)
    S["pdbx_entity_src_syn"] = run_table(cur, "pdbx_entity_src_syn", load_pdbx_entity_src_syn, cur, eid, text)
    S["pdbx_entity_nonpoly"] = run_table(cur, "pdbx_entity_nonpoly", load_pdbx_entity_nonpoly, cur, eid, text)

    # T3
    S["struct_asym"] = run_table(cur, "struct_asym", load_struct_asym, cur, eid, text, sv)
    asym_ok = _count(cur, "struct_asym", eid) > 0

    S["pdbx_poly_seq_scheme"] = run_table(cur, "pdbx_poly_seq_scheme", load_pdbx_poly_seq_scheme, cur, eid, text) if asym_ok else 0
    S["struct_ref"]           = run_table(cur, "struct_ref",           load_struct_ref,            cur, eid, text, sv)
    S["struct_ref_seq"]       = run_table(cur, "struct_ref_seq",       load_struct_ref_seq,        cur, eid, text) if _count(cur, "struct_ref", eid) > 0 else 0

    # Assemblies last: they need their chains and operators.
    S["pdbx_struct_assembly"]  = run_table(cur, "pdbx_struct_assembly",  load_pdbx_struct_assembly,  cur, eid, text)
    S["pdbx_struct_oper_list"] = run_table(cur, "pdbx_struct_oper_list", load_pdbx_struct_oper_list, cur, eid, text)
    gen_ok = asym_ok and S["pdbx_struct_assembly"] > 0 and S["pdbx_struct_oper_list"] > 0
    S["pdbx_struct_assembly_gen"] = run_table(cur, "pdbx_struct_assembly_gen", load_pdbx_struct_assembly_gen, cur, eid, text) if gen_ok else 0
    S["pdbx_struct_assembly_gen_asym"] = _count(cur, "pdbx_struct_assembly_gen_asym", eid)

    # T4
    S["atom_sites"]          = run_table(cur, "atom_sites",          load_atom_sites,         cur, eid, sv)
    S["database_pdb_matrix"] = run_table(cur, "database_pdb_matrix", load_database_pdb_matrix,cur, eid, sv)
    if asym_ok:
        try:
            n = load_atom_site(cur, conn, eid, text)
            S["atom_site"] = n
            log.info("    atom_site: %d atoms", n)
        except Exception as e:
            log.warning("    ⚠  atom_site failed: %s", e)
            SKIPS.append(("atom_site", str(e).split('\n')[0]))
            S["atom_site"] = 0
    else:
        S["atom_site"] = 0

    # T5
    _sp(cur, "struct_conf_type")
    try:
        S["struct_conf_type"] = load_struct_conf_type(cur, text); _rel(cur, "struct_conf_type")
    except Exception as e:
        _rb(cur, "struct_conf_type"); S["struct_conf_type"] = 0
        SKIPS.append(("struct_conf_type", str(e).split('\n')[0]))

    S["struct_conf"]  = run_table(cur, "struct_conf",  load_struct_conf,  cur, eid, text)
    S["struct_sheet"] = run_table(cur, "struct_sheet", load_struct_sheet, cur, eid, text)

    if _count(cur, "struct_sheet", eid) > 0:
        S["struct_sheet_order"]      = run_table(cur, "struct_sheet_order",      load_struct_sheet_order,      cur, eid, text)
        S["struct_sheet_range"]      = run_table(cur, "struct_sheet_range",      load_struct_sheet_range,      cur, eid, text)
        S["pdbx_struct_sheet_hbond"] = run_table(cur, "pdbx_struct_sheet_hbond",load_pdbx_struct_sheet_hbond, cur, eid, text)
    else:
        S["struct_sheet_order"] = S["struct_sheet_range"] = S["pdbx_struct_sheet_hbond"] = 0

    # T6
    S["exptl"]    = run_table(cur, "exptl",    load_exptl,    cur, eid, text, sv)
    S["cell"]     = run_table(cur, "cell",     load_cell,     cur, eid, text, sv)
    S["symmetry"] = run_table(cur, "symmetry", load_symmetry, cur, eid, sv)
    S["reflns"]   = run_table(cur, "reflns",   load_reflns,   cur, eid, text, sv)
    S["diffrn"]   = run_table(cur, "diffrn",   load_diffrn,   cur, eid, text, sv)
    S["refine"]   = run_table(cur, "refine",   load_refine,   cur, eid, text, sv)
    S["em_3d_reconstruction"] = run_table(cur, "em_3d_reconstruction", load_em_3d_reconstruction, cur, eid, text)

    # T7
    S["chem_comp"] = run_table(cur, "chem_comp", load_chem_comp, cur, text)
    S["parent_bases"] = run_table(cur, "parent_bases", load_parent_bases, cur, text)

    # T8
    S["ndb_struct_ntc_overall"] = run_table(cur, "ndb_struct_ntc_overall", load_ndb_struct_ntc_overall, cur, eid, sv)
    S["ndb_struct_ntc_step"]    = run_table(cur, "ndb_struct_ntc_step",    load_ndb_struct_ntc_step,    cur, eid, text)
    step_ok = _count(cur, "ndb_struct_ntc_step", eid) > 0
    if step_ok:
        S["ndb_struct_ntc_step_summary"]      = run_table(cur, "ndb_struct_ntc_step_summary",      load_ndb_struct_ntc_step_summary,      cur, eid, text)
        S["ndb_struct_ntc_step_parameters"]   = run_table(cur, "ndb_struct_ntc_step_parameters",   load_ndb_struct_ntc_step_parameters,   cur, eid, text)
        S["ndb_struct_sugar_step_parameters"] = run_table(cur, "ndb_struct_sugar_step_parameters", load_ndb_struct_sugar_step_parameters, cur, eid, text)
    else:
        S["ndb_struct_ntc_step_summary"] = S["ndb_struct_ntc_step_parameters"] = S["ndb_struct_sugar_step_parameters"] = 0

    # Base pairs come from NApair (db/load_napair.py); the CIF's FR3D loops are not loaded (12.19).

    # T9
    S["pdbx_validate_rmsd_bond"]  = run_table(cur, "pdbx_validate_rmsd_bond",  load_pdbx_validate_rmsd_bond,  cur, eid, text)
    S["pdbx_validate_rmsd_angle"] = run_table(cur, "pdbx_validate_rmsd_angle", load_pdbx_validate_rmsd_angle, cur, eid, text)

    # Not saved here: mark_loaded saves the entry and its "finished" row together.
    return S


# ══════════════════════════════════════════════════════════════════════════════
#  SCHEMA VERIFICATION
# ══════════════════════════════════════════════════════════════════════════════

def verify(conn, eid):
    log.info("")
    log.info("══════════════════════════════════════════════════")
    log.info("  SCHEMA VERIFICATION — %s", eid)
    log.info("══════════════════════════════════════════════════")
    checks = [
        ("entry",                "SELECT id FROM entry WHERE id=%s"),
        ("struct title",         "SELECT title FROM struct WHERE entry_id=%s"),
        ("exptl method",         "SELECT method FROM exptl WHERE entry_id=%s"),
        ("space group",          "SELECT space_group_name_h_m FROM symmetry WHERE entry_id=%s"),
        ("cell a-axis",          "SELECT length_a FROM cell WHERE entry_id=%s"),
        ("refine R-work",        "SELECT ls_r_factor_r_work FROM refine WHERE entry_id=%s ORDER BY ordinal LIMIT 1"),
        ("EM resolution",        "SELECT MIN(resolution) FROM em_3d_reconstruction WHERE entry_id=%s"),
        ("entity count",         "SELECT COUNT(*) FROM entity WHERE entry_id=%s"),
        ("entity_poly count",    "SELECT COUNT(*) FROM entity_poly WHERE entry_id=%s"),
        ("struct_asym count",    "SELECT COUNT(*) FROM struct_asym WHERE entry_id=%s"),
        ("atom_site count",      "SELECT COUNT(*) FROM atom_site WHERE entry_id=%s"),
        ("chem_comp count",      "SELECT COUNT(*) FROM chem_comp"),
        ("ntc_step count",       "SELECT COUNT(*) FROM ndb_struct_ntc_step WHERE entry_id=%s"),
        ("ntc_summary count",    "SELECT COUNT(*) FROM ndb_struct_ntc_step_summary WHERE entry_id=%s"),
        ("ntc_params count",     "SELECT COUNT(*) FROM ndb_struct_ntc_step_parameters WHERE entry_id=%s"),
        ("sugar_params count",   "SELECT COUNT(*) FROM ndb_struct_sugar_step_parameters WHERE entry_id=%s"),
        ("bond_outliers",        "SELECT COUNT(*) FROM pdbx_validate_rmsd_bond WHERE entry_id=%s"),
        ("angle_outliers",       "SELECT COUNT(*) FROM pdbx_validate_rmsd_angle WHERE entry_id=%s"),
        ("FK atom→chain",
         "SELECT COUNT(*) FROM atom_site a JOIN struct_asym sa "
         "ON a.label_asym_id=sa.id AND a.entry_id=sa.entry_id WHERE a.entry_id=%s"),
        ("FK chain→entity",
         "SELECT COUNT(*) FROM struct_asym sa JOIN entity e "
         "ON sa.entity_id=e.id AND sa.entry_id=e.entry_id WHERE sa.entry_id=%s"),
        ("assemblies",           "SELECT COUNT(*) FROM pdbx_struct_assembly WHERE entry_id=%s"),
        ("assembly chains",      "SELECT COUNT(*) FROM pdbx_struct_assembly_gen_asym WHERE entry_id=%s"),
        ("FK ntc_step→entry",
         "SELECT COUNT(*) FROM ndb_struct_ntc_step s JOIN entry e ON s.entry_id=e.id WHERE s.entry_id=%s"),
    ]
    ok = warn = 0
    with conn.cursor() as cur:
        for name, q in checks:
            try:
                if "%s" in q:
                    cur.execute(q, (eid,))
                else:
                    cur.execute(q)
                val = cur.fetchone()[0]
                status = "✓" if val not in (None, 0, "") else "⚠"
                if status == "⚠": warn += 1
                else: ok += 1
                log.info("  %s  %-28s %s", status, name, val)
            except Exception as e:
                log.error("  ✗  %-28s ERROR: %s", name, e)
                warn += 1
    log.info("")
    log.info("  %d checks passed, %d warnings/empty", ok, warn)


# ══════════════════════════════════════════════════════════════════════════════
#  ENTRY POINT
# ══════════════════════════════════════════════════════════════════════════════

def main():
    p = argparse.ArgumentParser(description="NADB PostgreSQL unified loader (Tiers 1-9)")
    grp = p.add_mutually_exclusive_group(required=True)
    grp.add_argument("--cif",     help="Path to a single CIF file")
    grp.add_argument("--cif-dir", help="Directory of CIF files")
    p.add_argument("--pgdata", default=str(PGDATA_DIR), help="Postgres data directory")
    p.add_argument("--reset",  action="store_true",
                   help="Embedded mode only: drop and recreate the nadb database")
    p.add_argument("--env-file", default=".env",
                   help="File holding DB_HOST, DB_USER and friends (default: .env)")
    p.add_argument("--reload", action="store_true",
                   help="Load files even if they are already recorded as complete. "
                        "Each one is replaced in one step, so nothing is duplicated.")
    p.add_argument("--backup", metavar="FOLDER",
                   help="Dump the database into FOLDER before loading anything. "
                        "Required for a real server unless --no-backup is given.")
    p.add_argument("--no-backup", action="store_true",
                   help="Load without a backup (test or scratch databases only)")
    p.add_argument("--report", default=f"load-report-{time.strftime('%Y-%m-%d-%H%M%S')}.tsv",
                   help="Where to list every skipped table and entry not loaded "
                        "(written only if there is something to list)")
    args = p.parse_args()

    pgdata = Path(args.pgdata)
    pgdata.mkdir(parents=True, exist_ok=True)

    load_env_file(args.env_file)
    db_uri = external_uri()

    if db_uri:
        # A real server: db/migrate.mjs owns the schema, so nothing to apply.
        log.info("Using PostgreSQL at %s/%s",
                 os.environ["DB_HOST"], os.environ.get("DB_NAME", "na3db"))
        log.info("Schema is owned by db/migrations, not applying %s",
                 SCHEMA_FILE.name)
    else:
        # No DB_HOST: the embedded server, which creates its own schema.
        if pgserver is None:
            log.error("No DB_HOST set and pgserver is not installed.")
            log.error("Either set DB_HOST (see .env) or: pip install pgserver")
            sys.exit(1)

        log.info("No DB_HOST set, starting embedded postgres at %s", pgdata)
        server = pgserver.get_server(str(pgdata))
        log.info("Server URI: %s", server.get_uri())

        with psycopg.connect(server.get_uri(), autocommit=True) as c:
            with c.cursor() as cur:
                if args.reset:
                    cur.execute(f"DROP DATABASE IF EXISTS {DB_NAME}")
                    log.info("Dropped database %s", DB_NAME)
                cur.execute("SELECT 1 FROM pg_database WHERE datname=%s", (DB_NAME,))
                if not cur.fetchone():
                    cur.execute(f"CREATE DATABASE {DB_NAME} ENCODING 'UTF8'")
                    log.info("Created database %s", DB_NAME)
                else:
                    log.info("Database %s already exists", DB_NAME)

        db_uri = server.get_uri(database=DB_NAME)

        with psycopg.connect(db_uri) as c:
            with c.cursor() as cur:
                cur.execute(SCHEMA_FILE.read_text())
            c.commit()
        log.info("Schema applied ✓  (%d tables)", len(ALL_TABLES))

    cif_files = [args.cif] if args.cif else sorted(
        str(f) for f in Path(args.cif_dir).glob("*.cif"))
    if not cif_files:
        log.error("No CIF files found"); sys.exit(1)
    log.info("Found %d CIF file(s)", len(cif_files))

    # Partial entries are not in loaded_entries, so they count as pending.
    with psycopg.connect(db_uri) as conn:
        done = set() if args.reload else already_loaded(conn)

    pending = [f for f in cif_files if entry_id_from(f) not in done]
    skipped = len(cif_files) - len(pending)

    if skipped:
        log.info("Skipping %d file(s) already loaded. %d to do.", skipped, len(pending))
    if not pending:
        log.info("Nothing to do: every file is already loaded.")
        # A run stopped before its end left the search box stale.
        refresh_doc(db_uri)
        if args.backup:
            load_finished(args.backup)
        return

    # A real server keeps real data: never load into it without a way back.
    if os.environ.get("DB_HOST") and not args.no_backup:
        if not args.backup:
            log.error("Give --backup FOLDER to dump the database first, "
                      "or --no-backup for a test database.")
            sys.exit(1)
        backup_once(args.backup)

    # Repair what a previous run left half-written (only possible from runs
    # before each entry became one transaction).
    with psycopg.connect(db_uri) as conn:
        clean_partial_entries(conn)

    # Load files
    totals = {t: 0 for t in ALL_TABLES}
    errors = []
    report = []          # (entry, table, what happened)
    loaded = []          # entries this run saved
    with_pairs = set()   # ... whose file had NApair pairs

    for fp in pending:
        eid = entry_id_from(fp)
        try:
            with psycopg.connect(db_uri) as conn:
                S = load_one(conn, fp, eid, args.reload)

                if not S:
                    errors.append(fp)
                    report += [(eid, t, f"not loaded: {why}") for t, why in SKIPS] or [(eid, "-", "not loaded")]
                else:
                    report += [(eid, t, f"skipped: {why}") for t, why in SKIPS]
                    loaded.append(eid)
                    if S.get("ndb_base_pair_overall"):
                        with_pairs.add(eid)
                for t, n in S.items():
                    totals[t] = totals.get(t, 0) + (n or 0)
        except Exception as e:
            log.error("  ✗ Crash on %s: %s", fp, e)
            log.debug(traceback.format_exc())
            errors.append(fp)
            report.append((eid, "-", f"not loaded: {str(e).splitlines()[0] if str(e) else type(e).__name__}"))

    # Summary
    log.info("")
    log.info("══════════════════════════════════════════════════")
    log.info("  LOAD COMPLETE — %d file(s), %d error(s)", len(pending), len(errors))
    log.info("══════════════════════════════════════════════════")
    log.info("  %-40s  %s", "Table", "Rows")
    log.info("  " + "-"*50)
    for t in ALL_TABLES + ln.TABLES:
        log.info("  %-40s  %d", t, totals.get(t, 0))

    refresh_doc(db_uri)

    # Every entry this run saved, not only the last one.
    if loaded:
        with psycopg.connect(db_uri) as conn:
            problems = check_loaded(conn, loaded, with_pairs)
        report += [(e, "-", f"check: {why}") for e, why in problems]
        log.info("Checked %d new entr%s: %s", len(loaded), "y" if len(loaded) == 1 else "ies",
                 f"{len(problems)} problem(s)" if problems else "all have chains, atoms and their pairs")
        # One file: the long printout, as before.
        if args.cif:
            with psycopg.connect(db_uri) as conn:
                verify(conn, loaded[0])

    if errors:
        log.warning("Files with errors: %s", errors)

    # The load is finished when nothing is left to retry; then a new load gets a new backup.
    if args.backup:
        if errors:
            log.warning("Load not finished: a restart keeps using this load's backup.")
        else:
            load_finished(args.backup)

    # Over thousands of files nobody reads the warnings above: one list at the end.
    if report:
        with open(args.report, "w") as f:
            f.write("entry\ttable\twhat happened\n")
            f.writelines(f"{e}\t{t}\t{w}\n" for e, t, w in report)
        log.warning("%d skipped table(s) or entries not loaded, listed in %s:", len(report), args.report)
        for e, t, w in report[:30]:
            log.warning("  %-6s %-32s %s", e, t, w)
        if len(report) > 30:
            log.warning("  ... and %d more in the file", len(report) - 30)
    else:
        log.info("Nothing skipped: every table of every file was loaded.")


if __name__ == "__main__":
    main()
