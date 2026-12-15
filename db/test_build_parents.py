"""The rules of db/build_parents.py, on NAKB's records of real codes.

Run: python3 db/test_build_parents.py
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))
from build_parents import parent_of  # noqa: E402

BASE_GONE = [{"change_type": "removal", "change_location": "base", "parent_element": e, "parent_atom": a}
             for a, e in [("N9", "N"), ("C8", "C"), ("N7", "N"), ("H8", "H")]]


class ParentOf(unittest.TestCase):
    def test_modified_ribonucleotides_get_their_base(self):
        # 2'-O-methylpseudouridine, LNA 5-methyl-C, cmo5U, L-uridine
        self.assertEqual(parent_of("RNA linking", "2'-O-methylpseudouridine-5'-monophosphate",
                                   {"standard_base": ["U"]}, None), "U")
        self.assertEqual(parent_of("RNA linking", "LCC", {"standard_base": ["C"]}, None), "C")
        self.assertEqual(parent_of("L-RNA linking", "L-URIDINE-5'-MONOPHOSPHATE", {"standard_base": ["U"]}, "U"), "U")

    def test_abasic_sugar_keeps_no_parent(self):
        # 3DR has no base; NAKB still names DA
        self.assertIsNone(parent_of("DNA linking", "1',2'-DIDEOXYRIBOFURANOSE-5'-PHOSPHATE",
                                    {"standard_base": ["DA"], "changes": BASE_GONE}, None))

    def test_one_base_atom_changed_is_still_that_base(self):
        lesion = {"standard_base": ["DG"], "changes": BASE_GONE[:1]}
        self.assertEqual(parent_of("DNA linking", "guanidinohydantoin", lesion, None), "DG")

    def test_thymine_dimer_has_no_single_parent(self):
        self.assertIsNone(parent_of("DNA linking", "Thymine dimer", {"standard_base": ["DT"]}, "TT"))
        self.assertIsNone(parent_of("DNA linking", "x", {"standard_base": ["DA", "DT"]}, None))

    def test_pdb_dictionary_parent_comes_first(self):
        # A1CAM is not in NAKB's records; the PDB names U
        self.assertEqual(parent_of("RNA linking", "A1CAM", None, None, "U"), "U")
        self.assertEqual(parent_of("DNA linking", "x", {"standard_base": ["DT"]}, None, "DC"), "DC")

    def test_two_nucleotides_in_one_code(self):
        self.assertIsNone(parent_of("DNA linking", "05A", {"standard_base": ["DT"]}, None, "DT,DT"))

    def test_a_sugar_parent_is_not_a_base(self):
        # HSX's PDB parent is RIB, a ribose: NAKB decides, and it has nothing
        self.assertIsNone(parent_of("saccharide", "HSX", None, None, "RIB"))

    def test_not_a_nucleotide(self):
        self.assertIsNone(parent_of("L-peptide linking", "PHENYLALANINE", None, "F"))

    def test_deoxyuridine_is_u_not_t(self):
        # NAKB writes DT for every deoxy pyrimidine-2,4-dione
        self.assertEqual(parent_of("DNA linking", "5-FLUORO-2'-DEOXYURIDINE-5'-MONOPHOSPHATE",
                                   {"standard_base": ["DT"]}, None), "DU")
        self.assertEqual(parent_of("DNA linking", "2-thio-thymidine", {"standard_base": ["DT"]}, None), "DT")
        self.assertEqual(parent_of("DNA linking", "5-methyl-2'-deoxyuridine", {"standard_base": ["DT"]}, None), "DT")

    def test_pdb_letter_settles_t_or_u(self):
        self.assertEqual(parent_of("DNA linking", "2'-O-methyluridine-5'-phosphorothioate",
                                   {"standard_base": ["DT"]}, "U"), "DU")

    def test_watson_crick_nitrogen_gone_is_not_that_base(self):
        n1_n3 = {"standard_base": ["DT"], "changes": [
            {"parent_atom": a, "parent_element": "N", "change_type": "replacement", "change_location": "base"}
            for a in ("N1", "N3")]}
        self.assertIsNone(parent_of("DNA linking", "difluorotoluene", n1_n3, "N"))  # DFT
        deaza1 = {"standard_base": ["A"], "changes": n1_n3["changes"][:1]}
        self.assertIsNone(parent_of("RNA linking", "N1-deaza-adenosine", deaza1, None))  # 1DP
        # 3-deazaadenine changes the minor groove edge only: still A
        deaza3 = {"standard_base": ["DA"], "changes": n1_n3["changes"][1:]}
        self.assertEqual(parent_of("DNA linking", "3-deaza", deaza3, None), "DA")  # 4DU

    def test_carbon_linked_pyrimidine(self):
        c_link = [{"parent_atom": "N1", "parent_element": "N", "change_type": "replacement", "change_location": "base"}]
        # pseudouridine stays U; Benner's Z (1W5) is not C
        self.assertEqual(parent_of("RNA linking", "2'-O-methylpseudouridine", {"standard_base": ["U"], "changes": c_link},
                                   None), "U")
        self.assertIsNone(parent_of("DNA linking", "6-amino-5-nitropyridin-3-yl", {"standard_base": ["DC"],
                                                                                  "changes": c_link}, None))

    def test_read_by_hand(self):
        self.assertIsNone(parent_of("RNA linking", "DIGUANOSINE-5'-TRIPHOSPHATE", {"standard_base": ["G"]}, None,
                                    None, "GP3"))

    def test_rna_residue_is_never_t(self):
        self.assertEqual(parent_of("RNA linking", "2'-trifluoromethylthio-2'-deoxyuridine",
                                   {"standard_base": ["DT"]}, None), "U")


if __name__ == "__main__":
    unittest.main()
