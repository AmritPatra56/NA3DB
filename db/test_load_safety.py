"""Loading is safe for the people using the site at the same time.

Each entry is one transaction: a reader sees the old version or the new one,
never half, and a crash leaves nothing behind. Runs against the test database
(.env.test) with a made-up entry ZZLS that is removed afterwards; skipped when
there is no .env.test.

    python3 -m unittest db/test_load_safety.py
"""
import os
import tempfile
import time
import importlib.util
import unittest
from pathlib import Path
from unittest import mock

_spec = importlib.util.spec_from_file_location(
    "load_cif", Path(__file__).with_name("load_cif.py"))
lc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(lc)

ENV = Path(__file__).resolve().parent.parent / ".env.test"
if not ENV.exists():
    ENV = Path(os.environ.get("NA3DB_ENV_TEST", ENV))

ID = "ZZLS"


def cif(title, atoms, poly_type="polyribonucleotide", residues=("G",)):
    rows = "\n".join(
        f"ATOM {i} C C{i} . G A 1 1 ? {i}.0 0.0 0.0 1.0 20.0 1 G A C{i} 1"
        for i in range(1, atoms + 1))
    seq = "\n".join(f"1 {n} {code} n" for n, code in enumerate(residues, 1))
    return f"""data_{ID}
_entity_poly.entity_id 1
_entity_poly.type {poly_type}
loop_
_entity_poly_seq.entity_id
_entity_poly_seq.num
_entity_poly_seq.mon_id
_entity_poly_seq.hetero
{seq}
_struct.entry_id {ID}
_struct.title '{title}'
_entity.id 1
_entity.type polymer
_entity.pdbx_description 'test RNA'
_struct_asym.id A
_struct_asym.entity_id 1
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
{rows}
"""


@unittest.skipUnless(ENV.exists(), "no .env.test")
class LoadSafety(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        lc.load_env_file(str(ENV))
        cls.uri = lc.external_uri()
        cls.dir = tempfile.TemporaryDirectory()

    @classmethod
    def tearDownClass(cls):
        cls.dir.cleanup()

    def setUp(self):
        self.remove()

    def tearDown(self):
        self.remove()

    def remove(self):
        with lc.psycopg.connect(self.uri) as c:
            c.execute("DELETE FROM entry WHERE id = %s", (ID,))
            c.execute("DELETE FROM loaded_entries WHERE entry_id = %s", (ID,))

    def file(self, title, atoms):
        path = Path(self.dir.name) / f"{ID.lower()}.cif"
        path.write_text(cif(title, atoms))
        return str(path)

    def seen(self):
        """What a visitor's connection sees right now: title, atoms, finished."""
        with lc.psycopg.connect(self.uri) as c:
            return c.execute("""
                SELECT (SELECT title FROM struct WHERE entry_id = %(id)s),
                       (SELECT count(*) FROM atom_site WHERE entry_id = %(id)s),
                       (SELECT count(*) FROM entry WHERE id = %(id)s),
                       (SELECT count(*) FROM loaded_entries WHERE entry_id = %(id)s)
            """, {"id": ID}).fetchone()

    def load(self, path, reload=False):
        with lc.psycopg.connect(self.uri) as c:
            return lc.load_one(c, path, ID, reload)

    def test_a_normal_load_saves_everything(self):
        S = self.load(self.file("Old title", 5))
        self.assertEqual(S["atom_site"], 5)
        self.assertEqual(self.seen(), ("Old title", 5, 1, 1))

    def test_the_atom_count_is_stored_with_the_entry(self):
        # The page shows it from entry.atom_count, not by counting atom_site (migration 026, 18.23).
        self.load(self.file("Atoms", 5))
        with lc.psycopg.connect(self.uri) as c:
            self.assertEqual(c.execute("SELECT atom_count FROM entry WHERE id = %s", (ID,)).fetchone()[0], 5)

    def test_each_chains_numbers_are_stored_with_the_entry(self):
        # Same sequence lists ~200 chains and picks the best model from these, not from residues and steps (migration 028, 18.23).
        path = self.file("Steps", 5)
        self.load(path)
        with lc.psycopg.connect(self.uri) as c:
            c.execute("INSERT INTO struct_asym (id, entry_id, entity_id) VALUES ('A', %s, '1') ON CONFLICT DO NOTHING", (ID,))
            for n, seen in ((1, "G"), (2, None)):
                c.execute("""INSERT INTO pdbx_poly_seq_scheme (id, asym_id, entry_id, entity_id, seq_id, mon_id, pdb_strand_id, auth_mon_id)
                             VALUES ((SELECT coalesce(max(id), 0) + 1 FROM pdbx_poly_seq_scheme), 'A', %s, '1', %s, 'G', 'A', %s)""",
                          (ID, n, seen))
            for step, confal in ((1, 40), (2, 61)):
                c.execute("""INSERT INTO ndb_struct_ntc_step (id, entry_id, label_asym_id_1, label_asym_id_2, label_seq_id_1, label_seq_id_2)
                             VALUES (%s, %s, 'A', 'A', %s, %s)""", (step, ID, step, step + 1))
                c.execute("INSERT INTO ndb_struct_ntc_step_summary (step_id, entry_id, assigned_ntc, confal_score) VALUES (%s, %s, 'AA00', %s)",
                          (step, ID, confal))
            with c.cursor() as cur:
                lc.mark_loaded(c, cur, ID, path)
            self.assertEqual(c.execute("SELECT asym_id, seen, length, confal FROM chain_numbers WHERE entry_id = %s", (ID,)).fetchall(),
                             [("A", 1, 2, 51)])

    def analog_families(self):
        with lc.psycopg.connect(self.uri) as c:
            return c.execute("SELECT analog_families FROM entry WHERE id = %s", (ID,)).fetchone()[0]

    def test_a_pna_strand_filed_as_dna_is_still_an_analog(self):
        path = Path(self.dir.name) / f"{ID.lower()}.cif"
        path.write_text(cif("PNA", 1, "polydeoxyribonucleotide", ("TPN", "CPN", "DA")))
        self.load(str(path))
        self.assertEqual(self.analog_families(), ["PNA"])

    def test_plain_rna_has_no_analog(self):
        self.load(self.file("Plain", 1))
        self.assertEqual(self.analog_families(), [])

    def methods(self):
        with lc.psycopg.connect(self.uri) as c:
            return c.execute("SELECT ordinal, method FROM exptl WHERE entry_id = %s ORDER BY ordinal",
                             (ID,)).fetchall()

    def test_every_experimental_method_is_kept_in_file_order(self):
        # As in 1OLN: NMR distances, then docking, for its one model.
        path = Path(self.dir.name) / f"{ID.lower()}.cif"
        path.write_text(cif("Two methods", 1) + f"""loop_
_exptl.entry_id
_exptl.method
_exptl.crystals_number
{ID} 'SOLUTION NMR'      ?
{ID} 'THEORETICAL MODEL' ?
""")
        self.load(str(path))
        self.assertEqual(self.methods(), [(1, "SOLUTION NMR"), (2, "THEORETICAL MODEL")])

    def test_a_single_method_is_one_row(self):
        path = Path(self.dir.name) / f"{ID.lower()}.cif"
        path.write_text(cif("One method", 1) + f"_exptl.entry_id {ID}\n_exptl.method 'X-RAY DIFFRACTION'\n")
        self.load(str(path))
        self.assertEqual(self.methods(), [(1, "X-RAY DIFFRACTION")])

    def test_nothing_is_visible_until_the_entry_is_complete(self):
        during = []
        real = lc.mark_loaded

        def look_then_save(*args):
            during.append(self.seen())
            real(*args)

        with mock.patch.object(lc, "mark_loaded", look_then_save):
            self.load(self.file("Old title", 5))

        self.assertEqual(during, [(None, 0, 0, 0)])
        self.assertEqual(self.seen(), ("Old title", 5, 1, 1))

    def test_many_atoms_in_batches_are_still_one_save(self):
        during = []
        real = lc.mark_loaded

        def look_then_save(*args):
            during.append(self.seen())
            real(*args)

        with mock.patch.object(lc, "ATOM_BATCH", 3), \
             mock.patch.object(lc, "mark_loaded", look_then_save):
            self.load(self.file("Old title", 10))

        self.assertEqual(during, [(None, 0, 0, 0)])
        self.assertEqual(self.seen(), ("Old title", 10, 1, 1))

    def test_a_crash_leaves_nothing_behind(self):
        def crash(*args):
            raise RuntimeError("power cut")

        with mock.patch.object(lc, "mark_loaded", crash):
            with self.assertRaises(RuntimeError):
                self.load(self.file("Old title", 5))

        self.assertEqual(self.seen(), (None, 0, 0, 0))

    def test_a_reload_shows_the_old_version_until_the_new_one_is_complete(self):
        self.load(self.file("Old title", 5))
        during = []
        real = lc.mark_loaded

        def look_then_save(*args):
            during.append(self.seen())
            real(*args)

        with mock.patch.object(lc, "mark_loaded", look_then_save):
            self.load(self.file("New title", 7), reload=True)

        self.assertEqual(during, [("Old title", 5, 1, 1)])
        self.assertEqual(self.seen(), ("New title", 7, 1, 1))

    def test_a_failed_reload_keeps_the_old_version(self):
        self.load(self.file("Old title", 5))

        def crash(*args):
            raise RuntimeError("power cut")

        with mock.patch.object(lc, "mark_loaded", crash):
            with self.assertRaises(RuntimeError):
                self.load(self.file("New title", 7), reload=True)

        self.assertEqual(self.seen(), ("Old title", 5, 1, 1))

    def test_a_file_that_cannot_be_loaded_saves_nothing(self):
        path = Path(self.dir.name) / "broken.cif"
        path.write_text("not a cif file\n")
        with lc.psycopg.connect(self.uri) as c:
            self.assertEqual(lc.load_one(c, str(path), ID), {})
        self.assertEqual(self.seen(), (None, 0, 0, 0))

    def test_a_lost_small_table_is_listed_and_the_entry_still_loads(self):
        with mock.patch.object(lc, "load_struct", side_effect=ValueError("odd title")):
            S = self.load(self.file("Old title", 5))
        self.assertTrue(S)
        self.assertEqual(self.seen(), (None, 5, 1, 1))
        self.assertEqual(lc.SKIPS, [("struct", "odd title")])

    def test_a_lost_atom_table_keeps_the_entry_out(self):
        with mock.patch.object(lc, "load_atom_site", side_effect=ValueError("bad coordinate")):
            self.assertEqual(self.load(self.file("Old title", 5)), {})
        self.assertEqual(self.seen(), (None, 0, 0, 0))
        self.assertEqual(lc.SKIPS, [("atom_site", "bad coordinate")])

    def test_a_lost_chain_table_keeps_the_entry_out(self):
        with mock.patch.object(lc, "load_struct_asym", side_effect=ValueError("bad chain")):
            self.assertEqual(self.load(self.file("Old title", 5)), {})
        self.assertEqual(self.seen(), (None, 0, 0, 0))

    def test_the_run_writes_a_report_of_every_loss(self):
        report = Path(self.dir.name) / "report.tsv"
        argv = ["load_cif.py", "--cif", self.file("Old title", 5), "--env-file", str(ENV),
                "--no-backup", "--report", str(report)]
        with mock.patch.object(lc, "load_struct", side_effect=ValueError("odd title")), \
             mock.patch.object(lc.sys, "argv", argv):
            lc.main()
        self.assertEqual(report.read_text().splitlines(),
                         ["entry\ttable\twhat happened", f"{ID}\tstruct\tskipped: odd title"])

    def test_a_clean_run_writes_no_report(self):
        report = Path(self.dir.name) / "clean.tsv"
        argv = ["load_cif.py", "--cif", self.file("Old title", 5), "--env-file", str(ENV),
                "--no-backup", "--report", str(report)]
        with mock.patch.object(lc.sys, "argv", argv):
            lc.main()
        self.assertFalse(report.exists())

    def run_main(self, path, *extra):
        argv = ["load_cif.py", "--cif", path, "--env-file", str(ENV),
                "--report", str(Path(self.dir.name) / "report.tsv"), *extra]
        with mock.patch.object(lc.sys, "argv", argv):
            lc.main()

    def test_a_restart_reuses_the_backup_of_the_unfinished_load(self):
        out = Path(self.dir.name) / "restart-backups"
        path = self.file("Old title", 5)
        with mock.patch.object(lc, "load_atom_site", side_effect=ValueError("power cut")):
            self.run_main(path, "--backup", str(out))       # stops with the entry not loaded
        self.run_main(path, "--backup", str(out))           # the restart finishes it
        self.assertEqual(len(list(out.glob("*.dump"))), 1)
        self.assertEqual(self.seen()[2:], (1, 1))
        time.sleep(1.1)                                     # dump names are per second
        self.remove()
        self.run_main(path, "--backup", str(out))           # a new load gets its own backup
        self.assertEqual(len(list(out.glob("*.dump"))), 2)

    def test_a_run_with_nothing_left_still_refreshes_search(self):
        path = self.file("Old title", 5)
        self.load(path)
        with mock.patch.object(lc, "refresh_doc") as refresh:
            self.run_main(path, "--no-backup")
        refresh.assert_called_once()

    def test_the_end_check_finds_what_a_page_would_miss(self):
        self.load(self.file("Old title", 5))
        with lc.psycopg.connect(self.uri) as c:
            self.assertEqual(lc.check_loaded(c, [ID], set()), [])
            self.assertEqual(lc.check_loaded(c, [ID], {ID}), [(ID, "no NApair pairs")])
            c.execute("DELETE FROM atom_site WHERE entry_id = %s", (ID,))
            self.assertEqual(lc.check_loaded(c, [ID], set()), [(ID, "no atoms")])

    def test_backup_writes_a_whole_dump_and_no_part_file(self):
        out = Path(self.dir.name) / "backups"
        dump = lc.backup_before_load(out)
        self.assertTrue(dump.name.startswith(os.environ["DB_NAME"] + "-before-load-"))
        self.assertGreater(dump.stat().st_size, 1000)
        self.assertEqual(list(out.glob("*.part")), [])
        self.assertEqual(dump.read_bytes()[:5], b"PGDMP")

    def test_a_failed_backup_stops_before_anything_is_loaded(self):
        with mock.patch.dict(os.environ, {"DB_NAME": "na3db_no_such_database"}):
            with self.assertRaises(SystemExit):
                lc.backup_before_load(Path(self.dir.name) / "failed")
        self.assertEqual(list((Path(self.dir.name) / "failed").glob("*")), [])


if __name__ == "__main__":
    unittest.main()
