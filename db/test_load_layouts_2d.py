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


if __name__ == "__main__":
    unittest.main()
