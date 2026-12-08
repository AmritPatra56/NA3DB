import json
import unittest

from load_layouts_2d import row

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


if __name__ == "__main__":
    unittest.main()
