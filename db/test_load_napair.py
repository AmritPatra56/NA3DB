"""Tests for load_napair.py, load_napair_curated.py and the data rules in napair_rules.sql.

Parser tests need no database. The load and rule tests use the test database
(.env.test) with a made-up entry ZZNP (RNA G1 C2 A3, chain A), loaded with
load_cif.py and removed afterwards; skipped when there is no .env.test. ZZNP's
score names a real curated pair, which is added for it unless already there.
Curated set tests run in a transaction that is always rolled back.

    cd db && python3 -m unittest test_load_napair
"""
import importlib.util
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent


def _module(name):
    spec = importlib.util.spec_from_file_location(name, HERE / f"{name}.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


ln = _module("load_napair")
lnc = _module("load_napair_curated")

ENV = HERE.parent / ".env.test"
if not ENV.exists():
    ENV = Path(os.environ.get("NA3DB_ENV_TEST", HERE.parents[1] / "interface" / ".env.test"))
REAL = Path(os.environ.get("NAPAIR_DIR", "/home/amrit/Documents/napair/data"))
REAL_CURATED = REAL.parent / "ndb-bp-ext-curated.cif"
ID = "ZZNP"

PAIR = "1 1 A 1 1 G ? . 1 A 1 2 C ? . 1 A 1 A 2"


# Two real curated pairs as in ndb-bp-ext-curated.cif (the second given an insertion code and an alt id).
# The first is ZZNP's nearest curated pair.
NEAREST = "9mtp_1A_G_2886_1_555_1A_C_2814_1_555"
CURATED_PAIRS = [
    f"{NEAREST} 9mtp 1 A  1  2886 G  . ? 1_555 A  1  2814 C  . ? 1_555 1A 2886 1A 2814",
    "1s72_0_G_2494_1_555_0_C_2493_1_555 1s72 1 A  1  2494 G  . A 1_555 A  1  2493 C  B ? 1_555 0  2494 0  2493",
]
CURATED_ANNOTATIONS = [
    f"2540 {NEAREST} cis   Watson-Crick Watson-Crick 1  cWW cWW_G-C cWW_G-C_1",
    "1    1s72_0_G_2494_1_555_0_C_2493_1_555 cis   Hoogsteen    Hoogsteen    7  cHH cHH_G-C cHH_G-C_1",
]
LIST_ITEMS = """id PDB_accession_code PDB_model_num label_asym_id_1 label_entity_id_1 label_seq_id_1 label_comp_id_1
label_alt_id_1 PDB_ins_code_1 struct_oper_id_1 label_asym_id_2 label_entity_id_2 label_seq_id_2 label_comp_id_2
label_alt_id_2 PDB_ins_code_2 struct_oper_id_2 auth_asym_id_1 auth_seq_id_1 auth_asym_id_2 auth_seq_id_2""".split()
ANNOTATION_ITEMS = """id base_pair_id orientation base_1_edge base_2_edge l-w_family_num l-w_family_name class
sub_class""".split()


def curated(pairs=CURATED_PAIRS, annotations=CURATED_ANNOTATIONS, extra_col=""):
    """A curated set in the layout of ndb-bp-ext-curated.cif."""
    head = lambda cat, items: "loop_\n" + "".join(f"_{cat}.{i}\n" for i in items)
    return ("data_ndb-bp-ext-curated\n" + head("ndb_base_pair_list_curated", LIST_ITEMS) + "\n".join(pairs) + "\n"
            + head("ndb_base_pair_annotation_curated", ANNOTATION_ITEMS + ([extra_col] if extra_col else []))
            + "\n".join(a + (" x" if extra_col else "") for a in annotations) + "\n")


def napair(pair=PAIR, extra_col=""):
    """A NApair file for ZZNP in the real layout: G1-C2 is a cWW pair, A3 is unpaired."""
    return f"""loop_
_ndb_base_pair_provenance.entry_id
_ndb_base_pair_provenance.software_id
_ndb_base_pair_provenance.software_name
_ndb_base_pair_provenance.software_version
_ndb_base_pair_provenance.software_url
_ndb_base_pair_provenance.bp_params_version
_ndb_base_pair_provenance.details
{ID} 1 NAPAIR 1.0 ? 1.0 'Base pair assignment using geometric parameters'

loop_
_ndb_base_pair_list.id
_ndb_base_pair_list.PDB_model_num
_ndb_base_pair_list.label_asym_id_1
_ndb_base_pair_list.label_entity_id_1
_ndb_base_pair_list.label_seq_id_1
_ndb_base_pair_list.label_comp_id_1
_ndb_base_pair_list.PDB_ins_code_1
_ndb_base_pair_list.label_alt_id_1
_ndb_base_pair_list.struct_oper_id_1
_ndb_base_pair_list.label_asym_id_2
_ndb_base_pair_list.label_entity_id_2
_ndb_base_pair_list.label_seq_id_2
_ndb_base_pair_list.label_comp_id_2
_ndb_base_pair_list.PDB_ins_code_2
_ndb_base_pair_list.label_alt_id_2
_ndb_base_pair_list.struct_oper_id_2
_ndb_base_pair_list.auth_asym_id_1
_ndb_base_pair_list.auth_seq_id_1
_ndb_base_pair_list.auth_asym_id_2
_ndb_base_pair_list.auth_seq_id_2{extra_col}
{pair}

loop_
_ndb_base_pair_annotation.id
_ndb_base_pair_annotation.base_pair_id
_ndb_base_pair_annotation.orientation
_ndb_base_pair_annotation.base_1_edge
_ndb_base_pair_annotation.base_2_edge
_ndb_base_pair_annotation.l-w_family_num
_ndb_base_pair_annotation.l-w_family_name
_ndb_base_pair_annotation.class
_ndb_base_pair_annotation.sub_class
_ndb_base_pair_annotation.details
1 1 cis Watson-Crick Watson-Crick 1 cWW cWW_G-C cWW_G-C_1 ?

loop_
_ndb_base_pair_validation.id
_ndb_base_pair_validation.base_pair_id
_ndb_base_pair_validation.napair_rmsd
_ndb_base_pair_validation.napasco_metric
_ndb_base_pair_validation.napasco_annotation
_ndb_base_pair_validation.nearest_curated_BP
_ndb_base_pair_validation.details
1 1 0.209 75.84 preferred {NEAREST} ?

loop_
_ndb_base_pair_overall.entry_id
_ndb_base_pair_overall.NAPASCO_global
_ndb_base_pair_overall.number_of_basepairs
_ndb_base_pair_overall.number_of_preferred
_ndb_base_pair_overall.number_of_of_concern
_ndb_base_pair_overall.number_of_not_applicable
_ndb_base_pair_overall.number_of_unpaired
{ID} 75.84 1 1 0 0 1

loop_
_ndb_base_pair_overall_model.entry_id
_ndb_base_pair_overall_model.PDB_model_num
_ndb_base_pair_overall_model.NAPASCO_global_model
_ndb_base_pair_overall_model.number_of_basepairs
_ndb_base_pair_overall_model.number_of_preferred
_ndb_base_pair_overall_model.number_of_of_concern
_ndb_base_pair_overall_model.number_of_not_applicable
_ndb_base_pair_overall_model.number_of_unpaired
{ID} 1 75.84 1 1 0 0 1

loop_
_ndb_base_unpaired_list.id
_ndb_base_unpaired_list.PDB_model_num
_ndb_base_unpaired_list.label_entity_id
_ndb_base_unpaired_list.label_asym_id
_ndb_base_unpaired_list.label_seq_id
_ndb_base_unpaired_list.label_comp_id
_ndb_base_unpaired_list.label_alt_id
_ndb_base_unpaired_list.PDB_ins_code
_ndb_base_unpaired_list.auth_asym_id
_ndb_base_unpaired_list.auth_seq_id
_ndb_base_unpaired_list.details
1 1 1 A 3 A . ? A 3 ?
"""


STRUCTURE = f"""data_{ID}
_struct.entry_id {ID}
_struct.title 'NApair loader test'
_entity.id 1
_entity.type polymer
_entity.pdbx_description 'test RNA'
_entity_poly.entity_id 1
_entity_poly.type polyribonucleotide
loop_
_entity_poly_seq.entity_id
_entity_poly_seq.num
_entity_poly_seq.mon_id
_entity_poly_seq.hetero
1 1 G n
1 2 C n
1 3 A n
_struct_asym.id A
_struct_asym.entity_id 1
loop_
_pdbx_poly_seq_scheme.asym_id
_pdbx_poly_seq_scheme.entity_id
_pdbx_poly_seq_scheme.seq_id
_pdbx_poly_seq_scheme.mon_id
_pdbx_poly_seq_scheme.ndb_seq_num
_pdbx_poly_seq_scheme.pdb_seq_num
_pdbx_poly_seq_scheme.auth_seq_num
_pdbx_poly_seq_scheme.pdb_mon_id
_pdbx_poly_seq_scheme.auth_mon_id
_pdbx_poly_seq_scheme.pdb_strand_id
_pdbx_poly_seq_scheme.pdb_ins_code
_pdbx_poly_seq_scheme.hetero
A 1 1 G 1 1 1 G G A . n
A 1 2 C 2 2 2 C C A . n
A 1 3 A 3 3 3 A A A . n
_pdbx_struct_oper_list.id 1
_pdbx_struct_oper_list.type 'identity operation'
_pdbx_struct_oper_list.name 1_555
_pdbx_struct_oper_list.symmetry_operation x,y,z
_pdbx_struct_oper_list.matrix[1][1] 1.0
_pdbx_struct_oper_list.matrix[1][2] 0.0
_pdbx_struct_oper_list.matrix[1][3] 0.0
_pdbx_struct_oper_list.vector[1] 0.0
_pdbx_struct_oper_list.matrix[2][1] 0.0
_pdbx_struct_oper_list.matrix[2][2] 1.0
_pdbx_struct_oper_list.matrix[2][3] 0.0
_pdbx_struct_oper_list.vector[2] 0.0
_pdbx_struct_oper_list.matrix[3][1] 0.0
_pdbx_struct_oper_list.matrix[3][2] 0.0
_pdbx_struct_oper_list.matrix[3][3] 1.0
_pdbx_struct_oper_list.vector[3] 0.0
loop_
_atom_site.group_PDB
_atom_site.id
_atom_site.type_symbol
_atom_site.label_atom_id
_atom_site.label_alt_id
_atom_site.label_comp_id
_atom_site.label_asym_id
_atom_site.label_entity_id
_atom_site.label_seq_id
_atom_site.pdbx_PDB_ins_code
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
_atom_site.occupancy
_atom_site.B_iso_or_equiv
_atom_site.auth_seq_id
_atom_site.auth_comp_id
_atom_site.auth_asym_id
_atom_site.auth_atom_id
_atom_site.pdbx_PDB_model_num
ATOM 1 C C1' . G A 1 1 ? 1.0 0.0 0.0 1.0 20.0 1 G A C1' 1
ATOM 2 C C1' . C A 1 2 ? 2.0 0.0 0.0 1.0 20.0 2 C A C1' 1
ATOM 3 C C1' . A A 1 3 ? 3.0 0.0 0.0 1.0 20.0 3 A A C1' 1
"""


class Parse(unittest.TestCase):
    def test_file_without_data_line_is_read(self):
        d = ln.parse(napair())
        self.assertEqual([len(d[t]) for t in ln.TABLES], [1, 1, 1, 1, 1, 1, 1])

    def test_dots_and_question_marks_become_none(self):
        pair = ln.parse(napair())["ndb_base_pair_list"][0]
        self.assertIsNone(pair["pdb_ins_code_1"])
        self.assertIsNone(pair["label_alt_id_1"])
        self.assertIsNone(ln.parse(napair())["ndb_base_pair_provenance"][0]["software_url"])

    def test_item_names_become_column_names(self):
        d = ln.parse(napair())
        self.assertEqual(d["ndb_base_pair_annotation"][0]["lw_family_name"], "cWW")
        self.assertIn("nearest_curated_bp", d["ndb_base_pair_validation"][0])
        self.assertIn("pdb_model_num", d["ndb_base_pair_list"][0])

    def test_quoted_text_keeps_spaces(self):
        self.assertEqual(ln.parse(napair())["ndb_base_pair_provenance"][0]["details"],
                         "Base pair assignment using geometric parameters")

    def test_entry_id_from_file_name(self):
        self.assertEqual(ln.entry_id_from("/x/1a4d_napair.cif"), "1A4D")

    def test_real_file_counts(self):
        f = REAL / "1a4d_napair.cif"
        if not f.exists():
            self.skipTest(f"{f} not found")
        d = ln.parse(f.read_text())
        self.assertEqual({t: len(d[t]) for t in ln.TABLES}, {
            "ndb_base_pair_provenance": 1, "ndb_base_pair_overall": 1, "ndb_base_pair_overall_model": 1,
            "ndb_base_pair_list": 17, "ndb_base_pair_annotation": 17, "ndb_base_pair_validation": 17,
            "ndb_base_unpaired_list": 7})


@unittest.skipUnless(ENV.exists(), "no .env.test")
class WithZZNP(unittest.TestCase):
    """ZZNP's structure is loaded once per class; its NApair rows are cleared before each test."""
    structure = STRUCTURE

    @classmethod
    def setUpClass(cls):
        ln.load_env_file(str(ENV))
        cls.uri = ln.db_uri()
        cls.dir = tempfile.TemporaryDirectory()
        lc = _module("load_cif")
        cls.remove_entry()
        path = Path(cls.dir.name) / f"{ID.lower()}.cif"
        path.write_text(cls.structure)
        with ln.psycopg.connect(cls.uri) as c:
            assert lc.load_one(c, str(path), ID), "the ZZNP structure did not load"
            # ZZNP's score names NEAREST; add it unless a loaded curated set already has it.
            d = ln.parse(curated(CURATED_PAIRS[:1], CURATED_ANNOTATIONS[:1]), lnc.TABLES)
            cls.added_nearest = not c.execute("SELECT 1 FROM ndb_base_pair_list_curated WHERE id = %s",
                                              (NEAREST,)).fetchone()
            if cls.added_nearest:
                for t in lnc.TABLES:
                    cols = list(d[t][0])
                    c.execute(f"INSERT INTO {t} ({', '.join(cols)}) VALUES ({', '.join(['%s'] * len(cols))})",
                              [d[t][0][k] for k in cols])

    @classmethod
    def tearDownClass(cls):
        cls.remove_entry()
        if cls.added_nearest:
            with ln.psycopg.connect(cls.uri) as c:
                c.execute("DELETE FROM ndb_base_pair_list_curated WHERE id = %s", (NEAREST,))
        cls.dir.cleanup()

    @classmethod
    def remove_entry(cls):
        with ln.psycopg.connect(cls.uri) as c:
            c.execute("DELETE FROM entry WHERE id = %s", (ID,))
            c.execute("DELETE FROM loaded_entries WHERE entry_id = %s", (ID,))

    def setUp(self):
        with ln.psycopg.connect(self.uri) as c:
            c.execute("DELETE FROM ndb_base_pair_provenance WHERE entry_id = %s", (ID,))
            c.execute("DELETE FROM ndb_base_pair_overall WHERE entry_id = %s", (ID,))

    def counts(self):
        with ln.psycopg.connect(self.uri) as c:
            return [c.execute(f"SELECT count(*) FROM {t} WHERE entry_id = %s", (ID,)).fetchone()[0]
                    for t in ln.TABLES]

    def load(self, text, reload=False):
        with ln.psycopg.connect(self.uri) as c:
            return ln.load_entry(c, ID, ln.parse(text), ln.table_columns(c.cursor()), reload)


class Load(WithZZNP):

    def test_every_table_gets_its_rows(self):
        self.load(napair())
        self.assertEqual(self.counts(), [1, 1, 1, 1, 1, 1, 1])

    def test_values_arrive_typed(self):
        self.load(napair())
        with ln.psycopg.connect(self.uri) as c:
            row = c.execute("""SELECT l.label_seq_id_2, a.lw_family_num, v.napasco_metric, l.pdb_ins_code_1
                               FROM ndb_base_pair_list l
                               JOIN ndb_base_pair_annotation a ON (a.entry_id, a.base_pair_id) = (l.entry_id, l.id)
                               JOIN ndb_base_pair_validation v ON (v.entry_id, v.id) = (a.entry_id, a.id)
                               WHERE l.entry_id = %s""", (ID,)).fetchone()
        self.assertEqual(row[:2], (2, 1))
        self.assertAlmostEqual(row[2], 75.84, places=2)
        self.assertIsNone(row[3])

    def test_reload_replaces_instead_of_doubling(self):
        self.load(napair())
        self.load(napair(), reload=True)
        self.assertEqual(self.counts(), [1, 1, 1, 1, 1, 1, 1])

    def test_a_second_load_without_reload_is_refused(self):
        self.load(napair())
        with self.assertRaises(Exception):
            self.load(napair())
        self.assertEqual(self.counts(), [1, 1, 1, 1, 1, 1, 1])

    def test_a_pair_on_a_missing_residue_leaves_nothing(self):
        with self.assertRaises(Exception):
            self.load(napair(pair="1 1 A 1 1 G ? . 1 A 1 9 C ? . 1 A 1 A 9"))
        self.assertEqual(self.counts(), [0] * 7)

    def test_a_pair_with_the_wrong_nucleotide_leaves_nothing(self):
        with self.assertRaises(Exception):
            self.load(napair(pair="1 1 A 1 1 G ? . 1 A 1 2 U ? . 1 A 1 A 2"))
        self.assertEqual(self.counts(), [0] * 7)

    def test_an_unknown_column_is_refused(self):
        with self.assertRaisesRegex(ValueError, "not in the table"):
            self.load(napair(pair=PAIR + " x", extra_col="\n_ndb_base_pair_list.new_item"))
        self.assertEqual(self.counts(), [0] * 7)

    def test_a_file_naming_another_entry_is_refused(self):
        with self.assertRaisesRegex(ValueError, "entry_id"):
            self.load(napair().replace(f"{ID} 1 NAPAIR", "1ABC 1 NAPAIR"))
        self.assertEqual(self.counts(), [0] * 7)

    def test_command_skips_entries_not_in_na3db_and_loaded_ones(self):
        d = Path(self.dir.name) / "napair"
        d.mkdir(exist_ok=True)
        (d / f"{ID.lower()}_napair.cif").write_text(napair())
        (d / "zzzz_napair.cif").write_text(napair())
        run = lambda *a: subprocess.run([sys.executable, str(HERE / "load_napair.py"), "--dir", str(d),
                                         "--env", str(ENV), *a], capture_output=True, text=True)
        first = run()
        self.assertEqual(first.returncode, 0, first.stderr)
        self.assertIn("1 to load, 0 already loaded, 1 not in NA3DB", first.stderr)
        self.assertIn("Not in NA3DB, skipped: ZZZZ", first.stderr)
        second = run()
        self.assertIn("0 to load, 1 already loaded", second.stderr)
        self.assertEqual(self.counts(), [1, 1, 1, 1, 1, 1, 1])


class OneFile(WithZZNP):
    """Kuba's files hold the structure, NtC and NApair in one {id}_annotated.cif;
    load_cif.py loads all of it in one transaction."""

    lc = _module("load_cif")

    def path(self):
        return Path(self.dir.name) / f"{ID.lower()}_annotated.cif"

    def load_one(self, pairs_text, reload=False):
        self.remove_entry()
        self.path().write_text(STRUCTURE + pairs_text)
        with ln.psycopg.connect(self.uri) as c:
            return self.lc.load_one(c, str(self.path()), self.lc.entry_id_from(self.path()), reload)

    def loaded(self):
        with ln.psycopg.connect(self.uri) as c:
            return bool(c.execute("SELECT 1 FROM loaded_entries WHERE entry_id = %s", (ID,)).fetchone())

    def test_structure_and_pairs_load_together(self):
        S = self.load_one(napair())
        self.assertTrue(self.loaded())
        self.assertEqual(self.counts(), [1, 1, 1, 1, 1, 1, 1])
        self.assertEqual(S["ndb_base_pair_list"], 1)

    def test_bad_pairs_keep_the_whole_entry_out(self):
        with self.assertRaisesRegex(Exception, "columns not in the table"):
            self.load_one(napair(pair=PAIR + " x", extra_col="\n_ndb_base_pair_list.new_item"))
        self.assertFalse(self.loaded())
        with ln.psycopg.connect(self.uri) as c:
            self.assertIsNone(c.execute("SELECT 1 FROM entry WHERE id = %s", (ID,)).fetchone())

    def test_reload_replaces_the_pairs(self):
        self.load_one(napair())
        with ln.psycopg.connect(self.uri) as c:
            self.lc.load_one(c, str(self.path()), ID, reload=True)
        self.assertEqual(self.counts(), [1, 1, 1, 1, 1, 1, 1])

    def test_without_the_curated_set_it_says_so(self):
        from unittest import mock
        with mock.patch.object(self.lc, "curated_set_loaded", return_value=False):
            with self.assertRaisesRegex(Exception, "load_napair_curated"):
                self.load_one(napair())
        self.assertFalse(self.loaded())


@unittest.skipUnless(ENV.exists(), "no .env.test")
class Curated(unittest.TestCase):
    """load_napair_curated.py, each test in a transaction that is rolled back."""

    def setUp(self):
        ln.load_env_file(str(ENV))
        self.c = ln.psycopg.connect(ln.db_uri())
        self.addCleanup(self.c.close)
        self.addCleanup(self.c.rollback)
        self.before = self.counts()

    def counts(self):
        return [self.c.execute(f"SELECT count(*) FROM {t}").fetchone()[0] for t in lnc.TABLES]

    def load(self, text):
        return lnc.load_curated(self.c, ln.parse(text, lnc.TABLES))

    def test_parse_reads_both_categories(self):
        d = ln.parse(curated(), lnc.TABLES)
        self.assertEqual([len(d[t]) for t in lnc.TABLES], [2, 2])
        self.assertEqual(d["ndb_base_pair_list_curated"][1]["pdb_ins_code_1"], "A")
        self.assertIsNone(d["ndb_base_pair_list_curated"][1]["pdb_ins_code_2"])
        self.assertEqual(d["ndb_base_pair_annotation_curated"][0]["lw_family_name"], "cWW")

    def test_real_file_counts(self):
        if not REAL_CURATED.exists():
            self.skipTest(f"{REAL_CURATED} not found")
        d = ln.parse(REAL_CURATED.read_text(), lnc.TABLES)
        self.assertEqual([len(d[t]) for t in lnc.TABLES], [4710, 4718])

    def test_the_set_is_replaced_whole(self):
        self.assertEqual(self.load(curated()), dict(zip(lnc.TABLES, [2, 2])))
        self.assertEqual(self.counts(), [2, 2])
        self.load(curated())
        self.assertEqual(self.counts(), [2, 2])

    def test_values_arrive_typed(self):
        self.load(curated())
        r = self.c.execute("SELECT label_seq_id_1, label_alt_id_2, pdb_accession_code FROM ndb_base_pair_list_curated "
                           "WHERE id = '1s72_0_G_2494_1_555_0_C_2493_1_555'").fetchone()
        self.assertEqual(r, (2494, "B", "1s72"))
        self.assertEqual(self.c.execute("SELECT lw_family_num FROM ndb_base_pair_annotation_curated WHERE id = 1")
                         .fetchone()[0], 7)

    def test_the_link_from_scores_is_checked_after_a_load(self):
        self.load(curated())
        self.assertTrue(self.c.execute("SELECT convalidated FROM pg_constraint WHERE conname = %s",
                                       (lnc.NEAREST_FK,)).fetchone()[0])

    def refused(self, text, message):
        with self.assertRaisesRegex(Exception, message):
            self.load(text)
        self.assertEqual(self.counts(), self.before)

    def test_an_annotation_of_a_missing_pair_keeps_the_old_set(self):
        self.refused(curated(CURATED_PAIRS[:1]), "foreign key")

    def test_a_wrong_family_keeps_the_old_set(self):
        self.refused(curated(annotations=[CURATED_ANNOTATIONS[0].replace(" cWW cWW_G-C", " cWH cWW_G-C"),
                                          CURATED_ANNOTATIONS[1]]), 'check constraint "bpac_')

    def test_an_unknown_column_keeps_the_old_set(self):
        self.refused(curated(extra_col="details"), "columns not in the table")


class CuratedLink(WithZZNP):
    """A score's nearest curated pair must exist, now and after a new curated set."""

    def test_a_new_set_without_a_scores_pair_is_refused(self):
        self.load(napair())
        with ln.psycopg.connect(self.uri) as c:
            with self.assertRaisesRegex(Exception, "fk_bpv_nearest_curated"):
                lnc.load_curated(c, ln.parse(curated(CURATED_PAIRS[1:], CURATED_ANNOTATIONS[1:]), lnc.TABLES))
            self.assertTrue(c.execute("SELECT 1 FROM ndb_base_pair_list_curated WHERE id = %s", (NEAREST,)).fetchone())

    def test_a_score_naming_an_unknown_curated_pair_is_refused(self):
        with self.assertRaisesRegex(Exception, "fk_bpv_nearest_curated"):
            self.load(napair().replace(NEAREST, "1abc_A_G_1_1_555_A_C_2_1_555"))
        self.assertEqual(self.counts(), [0] * 7)



def with_free(unpaired=False, side=None):
    """napair() plus one row on a free nucleotide (label_seq_id '?'), as in 11BQ, 5D4D and 9MTD.
    The file's counts include it, as NApair's do."""
    text = napair()
    if unpaired:
        text = text.replace("1 1 1 A 3 A . ? A 3 ?", "1 1 1 A 3 A . ? A 3 ?\n2 1 2 B ? GMP . ? B 101 ?")
        text = text.replace(f"{ID} 75.84 1 1 0 0 1", f"{ID} 75.84 1 1 0 0 2")
        text = text.replace(f"{ID} 1 75.84 1 1 0 0 1", f"{ID} 1 75.84 1 1 0 0 2")
    if side:
        free = "B 2 ? GMP ? ."
        pair = (f"2 1 A 1 1 G ? . 1 {free} 1 A 1 B 101" if side == 2
                else f"2 1 {free} 1 A 1 1 G ? . 1 B 101 A 1")
        text = text.replace(PAIR, PAIR + "\n" + pair)
        text = text.replace("1 1 cis Watson-Crick Watson-Crick 1 cWW cWW_G-C cWW_G-C_1 ?",
                            "1 1 cis Watson-Crick Watson-Crick 1 cWW cWW_G-C cWW_G-C_1 ?\n"
                            "2 2 cis Watson-Crick Watson-Crick 1 cWW cWW_G-C cWW_G-C_1 ?")
        text = text.replace(f"1 1 0.209 75.84 preferred {NEAREST} ?",
                            f"1 1 0.209 75.84 preferred {NEAREST} ?\n2 2 0.3 70.0 preferred {NEAREST} ?")
        text = text.replace(f"{ID} 75.84 1 1 0 0", f"{ID} 75.84 2 2 0 0")
        text = text.replace(f"{ID} 1 75.84 1 1 0 0", f"{ID} 1 75.84 2 2 0 0")
    return text


# ZZNP plus a free GMP: entity 2 is non-polymer, chain B, so it has no residue number.
STRUCTURE_FREE = STRUCTURE.replace(
    "_entity.id 1\n_entity.type polymer\n_entity.pdbx_description 'test RNA'\n",
    "loop_\n_entity.id\n_entity.type\n_entity.pdbx_description\n1 polymer 'test RNA'\n2 non-polymer 'free GMP'\n"
    "_pdbx_entity_nonpoly.entity_id 2\n_pdbx_entity_nonpoly.name 'free GMP'\n_pdbx_entity_nonpoly.comp_id GMP\n").replace(
    "_struct_asym.id A\n_struct_asym.entity_id 1\n",
    "loop_\n_struct_asym.id\n_struct_asym.entity_id\nA 1\nB 2\n")


class FreeNucleotides(WithZZNP):
    """A row on a free nucleotide (a non-polymer GMP, so no residue number) loads as NApair wrote it,
    with NApair's counts and score as published. An empty residue number anywhere else is refused (18.22)."""
    structure = STRUCTURE_FREE

    def broken_rules(self):
        with ln.psycopg.connect(self.uri) as c:
            return {n for n, (k, sql) in rules().items()
                    if k == "rule" and c.execute(f"SELECT count(*) FROM ({sql}) x WHERE coalesce(to_jsonb(x) ->> 'entry_id', %s) = %s",
                                                 (ID, ID)).fetchone()[0]}

    def totals(self):
        with ln.psycopg.connect(self.uri) as c:
            return c.execute("""SELECT o.napasco_global, o.number_of_basepairs, o.number_of_preferred, o.number_of_unpaired,
                                       m.number_of_basepairs, m.number_of_preferred, m.number_of_unpaired
                                FROM ndb_base_pair_overall o JOIN ndb_base_pair_overall_model m USING (entry_id)
                                WHERE entry_id = %s""", (ID,)).fetchone()

    def test_an_unpaired_free_nucleotide_loads_as_written(self):
        self.load(with_free(unpaired=True))
        self.assertEqual(self.counts(), [1, 1, 1, 1, 1, 1, 2])
        self.assertEqual(self.totals(), (75.84, 1, 1, 2, 1, 1, 2))
        with ln.psycopg.connect(self.uri) as c:
            self.assertEqual(c.execute("""SELECT label_asym_id, label_seq_id, label_comp_id, auth_seq_id
                                          FROM ndb_base_unpaired_list WHERE entry_id = %s AND label_entity_id = '2'""",
                                       (ID,)).fetchone(), ("B", None, "GMP", "101"))
        self.assertEqual(self.broken_rules(), set())

    def test_a_pair_with_a_free_nucleotide_on_either_side_loads_as_written(self):
        for side in (1, 2):
            with self.subTest(side=side):
                self.setUp()
                self.load(with_free(side=side))
                self.assertEqual(self.counts(), [1, 1, 1, 2, 2, 2, 1])
                self.assertEqual(self.totals(), (75.84, 2, 2, 1, 2, 2, 1))
                self.assertEqual(self.broken_rules(), set())

    def test_no_residue_number_on_a_chain_is_refused(self):
        with self.assertRaisesRegex(ValueError, "no residue number"):
            self.load(napair().replace("1 1 1 A 3 A . ? A 3 ?", "1 1 1 A ? A . ? A 3 ?"))
        self.assertEqual(self.counts(), [0] * 7)

    def test_a_free_nucleotide_must_be_the_compound_of_its_entity(self):
        with self.assertRaisesRegex(ValueError, "no residue number"):
            self.load(with_free(unpaired=True).replace("2 B ? GMP", "2 B ? CMP"))
        self.assertEqual(self.counts(), [0] * 7)

    def test_the_structure_loads_with_its_free_nucleotide_rows(self):
        lc = OneFile.lc
        self.remove_entry()
        path = Path(self.dir.name) / f"{ID.lower()}_annotated.cif"
        path.write_text(STRUCTURE_FREE + with_free(side=2))
        with ln.psycopg.connect(self.uri) as c:
            self.assertTrue(lc.load_one(c, str(path), ID))
        self.assertEqual(self.counts(), [1, 1, 1, 2, 2, 2, 1])
        self.assertEqual(lc.SKIPS, [])
        self.assertEqual(self.broken_rules(), set())

    def test_the_rules_also_see_a_free_nucleotide(self):
        """Its chain alone names it, so an empty residue number must not hide it from the rules."""
        free2 = "label_asym_id_2 = 'B' AND label_seq_id_2 IS NULL"
        breaks = {
            "never_paired_and_unpaired": (with_free(unpaired=True, side=2), None),
            "pair_not_with_itself": (with_free(side=2), "UPDATE ndb_base_pair_list SET label_asym_id_1 = 'B', label_entity_id_1 = '2', "
                                     f"label_seq_id_1 = NULL, label_comp_id_1 = 'GMP' WHERE {free2}"),
            "pair_listed_again_reversed": (with_free(side=2), copy_row("ndb_base_pair_list", """{"id": 3,
                "label_asym_id_1": "B", "label_entity_id_1": "2", "label_seq_id_1": null, "label_comp_id_1": "GMP", "auth_asym_id_1": "B", "auth_seq_id_1": "101",
                "label_asym_id_2": "A", "label_entity_id_2": "1", "label_seq_id_2": 1, "label_comp_id_2": "G", "auth_asym_id_2": "A", "auth_seq_id_2": "1"}""").replace(
                "LIMIT 1", f"AND {free2} LIMIT 1")),
        }
        for name, (text, change) in breaks.items():
            with self.subTest(rule=name), ln.psycopg.connect(self.uri) as c:
                with c.transaction(force_rollback=True):
                    ln.load_entry(c, ID, ln.parse(text), ln.table_columns(c.cursor()), False)
                    if change:
                        c.execute(change)
                    sql = rules()[name][1]
                    self.assertGreater(c.execute(f"SELECT count(*) FROM ({sql}) x WHERE entry_id = %s", (ID,)).fetchone()[0], 0)


def rules():
    """{name: (kind, sql)} from napair_rules.sql, the same file db/napair_rules.js reads."""
    out = {}
    for part in (HERE / "napair_rules.sql").read_text().split("\n-- rule: ")[1:]:
        head, *body = part.split("\n")
        name, kind, _ = (x.strip() for x in head.split("|"))
        out[name] = (kind, "\n".join(l for l in body if not l.startswith("--")).strip().rstrip(";"))
    return out


def copy_row(table, change):
    """INSERT a copy of ZZNP's first row of a table, with some columns changed."""
    return (f"INSERT INTO {table} SELECT (jsonb_populate_record(NULL::{table}, to_jsonb(x) || '{change}')).* "
            f"FROM {table} x WHERE entry_id = '{ID}' LIMIT 1")


# One break per rule, each on a clean ZZNP; the rule must catch it.
BREAKS = {
    "overall_counts_match_rows": "UPDATE ndb_base_pair_overall SET number_of_unpaired = 2",
    "model_counts_match_rows": "UPDATE ndb_base_pair_overall_model SET number_of_basepairs = 2",
    "overall_is_sum_of_models": "UPDATE ndb_base_pair_overall_model SET number_of_unpaired = 5",
    "global_score_only_when_scored": "UPDATE ndb_base_pair_overall SET napasco_global = NULL",
    "model_is_in_the_structure": copy_row("ndb_base_pair_overall_model", '{"pdb_model_num": 2}'),
    "pair_has_annotation": "DELETE FROM ndb_base_pair_annotation",
    "annotation_has_its_validation": "DELETE FROM ndb_base_pair_validation",
    "sub_class_once_per_pair": copy_row("ndb_base_pair_annotation", '{"id": 2}'),
    "scored_pair_has_rmsd_and_nearest": "UPDATE ndb_base_pair_validation SET nearest_curated_bp = NULL",
    "nearest_curated_has_same_sub_class": "UPDATE ndb_base_pair_annotation SET sub_class = 'cWW_G-C_2'",
    # The curated set has no entry: this break hits the fixture pair, rolled back like the others.
    "curated_pair_has_annotation": f"DELETE FROM ndb_base_pair_annotation_curated WHERE base_pair_id = '{NEAREST}'",
    "pair_not_with_itself": "UPDATE ndb_base_pair_list SET label_seq_id_2 = 1, label_comp_id_2 = 'G', auth_seq_id_2 = '1'",
    "pair_listed_once": copy_row("ndb_base_pair_list", '{"id": 2}'),
    "unpaired_listed_once": copy_row("ndb_base_unpaired_list", '{"id": 2}'),
    "never_paired_and_unpaired": copy_row("ndb_base_unpaired_list",
                                          '{"id": 2, "label_seq_id": 1, "label_comp_id": "G", "auth_seq_id": "1"}'),
    "author_numbers_match_structure": "UPDATE ndb_base_pair_list SET auth_seq_id_1 = '99'",
    "class_letters_are_parent_bases": "UPDATE ndb_base_pair_annotation SET class = 'cWW_A-C', sub_class = 'cWW_A-C_1'",
    "free_nucleotide_is_nonpolymer": "UPDATE ndb_base_unpaired_list SET label_seq_id = NULL",
    "pair_listed_again_reversed": copy_row("ndb_base_pair_list", """{"id": 2,
        "label_seq_id_1": 2, "label_comp_id_1": "C", "auth_seq_id_1": "2",
        "label_seq_id_2": 1, "label_comp_id_2": "G", "auth_seq_id_2": "1"}"""),
}


class Rules(WithZZNP):
    """Each rule in napair_rules.sql holds on a correct entry and catches its break."""

    def count(self, c, sql):
        """Rows of the rule for ZZNP; a rule on the curated set has no entry_id, so all its rows count."""
        return c.execute(f"SELECT count(*) FROM ({sql}) x WHERE coalesce(to_jsonb(x) ->> 'entry_id', %s) = %s",
                         (ID, ID)).fetchone()[0]

    def test_every_rule_has_a_break(self):
        self.assertEqual(sorted(BREAKS), sorted(rules()))

    def test_a_correct_entry_breaks_no_rule(self):
        self.load(napair())
        with ln.psycopg.connect(self.uri) as c:
            self.assertEqual({n: self.count(c, sql) for n, (_, sql) in rules().items()},
                             {n: 0 for n in rules()})

    def test_each_rule_catches_its_break(self):
        for name, (_, sql) in rules().items():
            with self.subTest(rule=name), ln.psycopg.connect(self.uri) as c:
                with c.transaction(force_rollback=True):
                    ln.load_entry(c, ID, ln.parse(napair()), ln.table_columns(c.cursor()), False)
                    b = BREAKS[name]
                    c.execute(b if "INSERT" in b or " WHERE " in b else b + f" WHERE entry_id = '{ID}'")
                    self.assertGreater(self.count(c, sql), 0)


if __name__ == "__main__":
    unittest.main()
