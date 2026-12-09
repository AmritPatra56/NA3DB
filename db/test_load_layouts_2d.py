import importlib.util
import json
import os
import tempfile
import unittest
from pathlib import Path

import psycopg

from load_layouts_2d import load_files, row

GOOD = {"entry_id": "8KD9", "asym_id": "O", "layout": "B_Val", "r2dt": "R2DT 2.3, pr-219",
        "width": 535.5, "height": 546.4, "points": [[2, 248.2, 0.0], [3, 248.2, 30.2]], "seconds": 12}


class Row(unittest.TestCase):
    def test_a_layout_file_becomes_a_row(self):
        r = row(GOOD)
        self.assertEqual(r[:6], ("8KD9", "O", "B_Val", "R2DT 2.3, pr-219", 535.5, 546.4))
        self.assertEqual(json.loads(r[6]), GOOD["points"])

    def test_no_points_is_refused(self):
        with self.assertRaises(ValueError):
            row({**GOOD, "points": []})

    def test_a_point_without_x_and_y_is_refused(self):
        with self.assertRaises(ValueError):
            row({**GOOD, "points": [[2, 248.2]]})


class GroupRow(unittest.TestCase):
    def test_a_group_keeps_each_point_s_strand(self):
        d = {"entry_id": "1LCD", "asym_id": "A+B", "layout": "R2R", "r2dt": "x", "width": 1, "height": 2,
             "points": [["A", 1, 0, 0], ["B", 1, 1, 2]]}
        self.assertEqual(json.loads(row(d)[6]), [["A", 1, 0, 0], ["B", 1, 1, 2]])

    def test_a_group_point_without_its_strand_is_refused(self):
        d = {"entry_id": "1LCD", "asym_id": "A+B", "layout": "R2R", "r2dt": "x", "width": 1, "height": 2,
             "points": [[1, 0, 0]]}
        with self.assertRaises(ValueError):
            row(d)


HERE = Path(__file__).resolve().parent
ENV = HERE.parent / ".env.test"
if not ENV.exists():
    ENV = Path(os.environ.get("NA3DB_ENV_TEST", ENV))


@unittest.skipUnless(ENV.exists(), "no .env.test")
class LoadFiles(unittest.TestCase):
    """Against the test database, with the made-up entry ZZLS (one RNA chain A)."""

    def setUp(self):
        spec = importlib.util.spec_from_file_location("test_load_safety", HERE / "test_load_safety.py")
        ts = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(ts)
        self.lc = ts.lc
        self.lc.load_env_file(str(ENV))
        self.uri = self.lc.external_uri()
        self.dir = tempfile.TemporaryDirectory()
        self.remove()
        path = Path(self.dir.name) / "zzls.cif"
        path.write_text(ts.cif("2D", 3))
        with psycopg.connect(self.uri) as c:
            assert self.lc.load_one(c, str(path), "ZZLS")

    def tearDown(self):
        self.remove()
        self.dir.cleanup()

    def remove(self):
        with psycopg.connect(self.uri) as c:
            c.execute("DELETE FROM entry WHERE id = 'ZZLS'")
            c.execute("DELETE FROM loaded_entries WHERE entry_id = 'ZZLS'")

    def write(self, name, d):
        f = Path(self.dir.name) / f"{name}.json"
        f.write_text(json.dumps(d))
        return f

    def test_one_bad_file_does_not_undo_the_others(self):
        good = self.write("ZZLS_A", {**GOOD, "entry_id": "ZZLS", "asym_id": "A"})
        # A group of chain A and its crystal copies: a name over 20 characters.
        long = "+".join(["A"] + [f"A:{n}" for n in range(2, 9)])
        group = self.write(f"ZZLS_{long}", {**GOOD, "entry_id": "ZZLS", "asym_id": long,
                                            "points": [["A", 1, 0, 0], ["A:2", 1, 1, 1]]})
        bad = self.write("ZZLS_B", {**GOOD, "entry_id": "ZZLS", "asym_id": "A", "points": []})
        with psycopg.connect(self.uri) as c:
            loaded, missing, refused = load_files(c, [good, group, bad])
        self.assertEqual((loaded, missing), (2, []))
        self.assertEqual([f for f, _ in refused], ["ZZLS_B"])
        with psycopg.connect(self.uri) as c:
            rows = c.execute("SELECT asym_id FROM layout_2d WHERE entry_id = 'ZZLS' ORDER BY 1").fetchall()
        self.assertEqual(rows, [("A",), (long,)])


if __name__ == "__main__":
    unittest.main()
