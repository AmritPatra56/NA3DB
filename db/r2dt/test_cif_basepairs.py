import sys, types, unittest
from pathlib import Path

# R2DT's own modules only exist inside the image; the rule under test needs neither.
for name in ("common", "standalone_lbn_script"):
    sys.modules.setdefault(name, types.ModuleType(name))
sys.path.insert(0, str(Path(__file__).parent))
from cif_basepairs import _fr3d_crossing  # noqa: E402

# 9CFN chain A (author numbers as columns): two helices that cross, and a lone pair 6-27.
PAIRS = [(2, 38), (3, 37), (4, 36), (6, 27), (7, 35), (8, 34), (9, 33), (10, 32), (11, 30),
         (14, 53), (16, 52), (17, 51), (18, 50), (19, 49), (21, 47), (22, 46), (23, 45)]
LETTERS = ["G"] * 60
for i, j in PAIRS:
    LETTERS[j] = "C"


class TestFr3dCrossing(unittest.TestCase):
    def test_9cfn_keeps_the_hackathon_helix_nested(self):
        crossing = dict(zip(PAIRS, _fr3d_crossing(PAIRS, LETTERS)))
        nested = [p for p, c in crossing.items() if c == 0]
        self.assertEqual(nested, [(2, 38), (3, 37), (4, 36), (7, 35), (8, 34), (9, 33), (10, 32), (11, 30)])
        self.assertEqual(crossing[(6, 27)], 5)
        self.assertEqual(crossing[(14, 53)], 8)

    def test_only_canonical_pairs_decide_the_nesting(self):
        # G-A (0,5) is shorter but not canonical, so the G-C (2,8) it crosses stays nested.
        letters = list("GxGxxAxxC")
        self.assertEqual(_fr3d_crossing([(0, 5), (2, 8)], letters), [1, 0])

    def test_modified_and_dna_letters_count_as_their_parent(self):
        self.assertEqual(_fr3d_crossing([(0, 3), (1, 5)], list("axxtxu")), [0, 1])

    def test_crossing_non_canonical_pairs_never_both_nest(self):
        self.assertEqual(_fr3d_crossing([(0, 4), (2, 6)], list("GxGxAxA")), [0, 1])


if __name__ == "__main__":
    unittest.main()
