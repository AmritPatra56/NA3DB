import tempfile
import unittest
from pathlib import Path

from gemmi import cif

from make_layouts_2d import chain_cif, cif_path, place, pairs_tsv, remembered_skips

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

    def test_ends_the_template_leaves_out_are_not_drawn(self):
        # The tRNA template has no CCA tail: R2DT draws 73 of 76 (1EHZ, 1EIY).
        self.assertEqual(place("GCGGA", chain(["G", "C", "G", "G", "A", "C", "C", "A"])), [1, 2, 3, 4, 5])
        self.assertEqual(place("CA", chain(["G", "C", "A", "U"], missing=(4,))), [2, 3])

    def test_a_part_that_fits_in_two_places_means_no_layout(self):
        self.assertIsNone(place("GA", chain(["G", "A", "C", "G", "A"])))

class PairsFile(unittest.TestCase):
    def test_one_line_per_pair(self):
        self.assertEqual(pairs_tsv([("902", "972", "cWW"), ("903", "905", "tHS")]), "902\t972\tcWW\n903\t905\ttHS\n")
        self.assertEqual(pairs_tsv([]), "")


# 1EFW-like: author numbers 19, 20, 20A on chain C (label A), a ligand on the same author chain,
# a second model and another chain.
ATOMS = """data_1EFW
loop_
_atom_site.group_PDB
_atom_site.id
_atom_site.label_atom_id
_atom_site.label_comp_id
_atom_site.label_asym_id
_atom_site.label_seq_id
_atom_site.pdbx_PDB_ins_code
_atom_site.auth_seq_id
_atom_site.auth_asym_id
_atom_site.pdbx_PDB_model_num
ATOM 1 "C1'" G A 1 ? 19 C 1
ATOM 2 "C1'" U A 2 ? 20 C 1
ATOM 3 "C1'" A A 3 A 20 C 1
HETATM 4 MG MG B . ? 101 C 1
ATOM 5 "C1'" C D 1 ? 1 E 1
ATOM 6 "C1'" G A 1 ? 19 C 2
#
_ndb_base_pair_list.pair_id 1
"""


class ChainCif(unittest.TestCase):
    """R2DT's residue reader keys residues by author number, so 20 and 20A became one and the
    drawing lost a nucleotide (1EFW, 134D). It is given the chain numbered by position instead."""

    def test_one_chain_numbered_by_position_without_insertion_codes(self):
        with tempfile.TemporaryDirectory() as d:
            src, out = Path(d) / "1efw_annotated.cif", Path(d) / "chain.cif"
            src.write_text(ATOMS)
            chain_cif(src, "A", out)
            block = cif.read(str(out))[0]
            rows = [list(r) for r in block.find("_atom_site.", ["label_comp_id", "label_seq_id", "auth_seq_id",
                                                                "pdbx_PDB_ins_code", "auth_asym_id", "pdbx_PDB_model_num"])]
            self.assertEqual(block.name, "1EFW")
            self.assertEqual(rows, [["G", "1", "1", "?", "C", "1"], ["U", "2", "2", "?", "C", "1"],
                                    ["A", "3", "3", "?", "C", "1"]])
            self.assertEqual(block.find_value("_ndb_base_pair_list.pair_id"), "1")  # R2DT checks the pair tables are there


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
