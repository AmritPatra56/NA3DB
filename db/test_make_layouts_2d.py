import unittest

from make_layouts_2d import place, pairs_tsv

# (label_seq_id, mon_id, auth number, modelled)
def chain(codes, missing=(), zero=False):
    return [(i, c, str(i - 1 if zero else i), i not in missing) for i, c in enumerate(codes, 1)]


class Place(unittest.TestCase):
    def test_every_residue_drawn(self):
        self.assertEqual(place("GCAU", chain(["G", "C", "A", "U"])), [1, 2, 3, 4])

    def test_only_modelled_residues_drawn(self):
        self.assertEqual(place("CA", chain(["G", "C", "A", "U"], missing=(1, 4))), [2, 3])

    def test_residue_numbered_zero_left_out(self):
        self.assertEqual(place("GCU", chain(["A", "G", "C", "U"], zero=True)), [2, 3, 4])

    def test_a_wrong_letter_means_no_layout(self):
        self.assertIsNone(place("GCAA", chain(["G", "C", "A", "U"])))

    def test_modified_residues_are_not_checked(self):
        self.assertEqual(place("GUA", chain(["G", "PSU", "A"])), [1, 2, 3])

    def test_dna_letters_in_a_hybrid(self):
        self.assertEqual(place("GTU", chain(["DG", "DT", "U"])), [1, 2, 3])

class PairsFile(unittest.TestCase):
    def test_one_line_per_pair(self):
        self.assertEqual(pairs_tsv([("902", "972", "cWW"), ("903", "905", "tHS")]), "902\t972\tcWW\n903\t905\ttHS\n")
        self.assertEqual(pairs_tsv([]), "")


if __name__ == "__main__":
    unittest.main()
