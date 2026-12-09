import tempfile
import unittest
from pathlib import Path

from make_layouts_2d import cif_path, place, pairs_tsv, remembered_skips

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


class CifPath(unittest.TestCase):
    def test_kuba_s_annotated_file_and_the_old_name_are_both_found(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "1b23_annotated.cif").write_text("data_1B23\n")
            (Path(d) / "1ehz.cif").write_text("data_1EHZ\n")
            self.assertEqual(cif_path(d, "1B23").name, "1b23_annotated.cif")
            self.assertEqual(cif_path(d, "1EHZ").name, "1ehz.cif")
            self.assertFalse(cif_path(d, "9XYZ").exists())


class Remembered(unittest.TestCase):
    def test_a_restart_skips_what_failed_for_good_and_retries_the_rest(self):
        with tempfile.TemporaryDirectory() as d:
            log = Path(d) / "log.tsv"
            log.write_text("1EHZ\tA\tok\tB_Phe\t60\n"
                           "1OB5\tB\tskip\tletters do not match\t111\n"
                           "4V88\tA5\tskip\tno drawing\t20\n"
                           "4V9F\t0\tskip\tR2DT took over an hour\t3600\n"
                           "1ABC\tA\tskip\tno CIF file\t0\n"
                           "2ABC\tA\tskip\tR2DT failed: podman out of disk\t3\n"
                           "1LCD\tA+B\tskip\tR2DT took over 5 minutes\t300\n"
                           "1XYZ\tA+B\tleft out\tonly 1 of 9 canonical pairs fit without crossing\t0\n")
            self.assertEqual(remembered_skips(log), {"1OB5_B", "4V88_A5", "4V9F_0", "1LCD_A+B"})
            self.assertEqual(remembered_skips(Path(d) / "none.tsv"), set())


if __name__ == "__main__":
    unittest.main()
