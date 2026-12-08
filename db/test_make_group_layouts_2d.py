import unittest

from make_group_layouts_2d import best_order, copy_rows, groups, two_fold, letter, max_nested, one_per_base, plan, shape


def strands(**seqs):
    return {c: {i: s for i, s in enumerate(seq, 1)} for c, seq in seqs.items()}


def duplex(a, b, n):
    """Strand a pairs with b antiparallel: a1-bn, a2-b(n-1), ..."""
    return [((a, i), (b, n + 1 - i)) for i in range(1, n + 1)]


class Letters(unittest.TestCase):
    def test_dna_and_rna_and_unknown(self):
        self.assertEqual([letter(c) for c in ["DA", "U", "DT", "PSU", None]], ["A", "U", "T", "N", "N"])


class Groups(unittest.TestCase):
    def test_a_duplex_is_one_group(self):
        L = strands(A="GCGC", B="GCGC")
        self.assertEqual(groups(duplex("A", "B", 4), L), [["A", "B"]])

    def test_three_pairs_are_a_contact_not_a_group(self):
        L = strands(A="GCGC", B="GCGC")
        self.assertEqual(groups(duplex("A", "B", 4)[:3], L), [])

    def test_a_nicked_duplex_is_one_group_of_three(self):
        L = strands(T="GGGGCCCC", P="GGGG", D="CCCC")
        pairs = [(("T", i), ("D", 5 - i)) for i in range(1, 5)] + [(("T", 4 + i), ("P", 5 - i)) for i in range(1, 5)]
        self.assertEqual(groups(pairs, L), [["D", "P", "T"]])


class Nested(unittest.TestCase):
    def test_the_largest_nested_set_wins_over_shortest_first(self):
        # two arcs (0,9) and (1,8) nest; (5,12) crosses both: keep the two
        self.assertEqual(max_nested([(0, 9), (1, 8), (5, 12)]), [(0, 9), (1, 8)])

    def test_nested_arcs_are_all_kept(self):
        self.assertEqual(max_nested([(0, 5), (1, 4), (6, 9)]), [(0, 5), (1, 4), (6, 9)])


class Order(unittest.TestCase):
    def test_a_duplex_folds_back_into_one_hairpin(self):
        L = strands(A="GGCC", B="GGCC")
        count, total, db = shape(["A", "B"], duplex("A", "B", 4), L, {"A": 4, "B": 4})
        self.assertEqual((count, total, db), (4, 4, "(((())))"))

    def test_a_loop_goes_between_strands(self):
        L = strands(A="GGCC", B="GGCC")
        self.assertEqual(shape(["A", "B"], duplex("A", "B", 4), L, {"A": 4, "B": 4}, "GAAA")[2], "((((....))))")

    def test_the_nicked_duplex_order_with_no_crossing(self):
        L = strands(T="GGGGCCCC", P="GGGG", D="CCCC")
        pairs = [(("T", 4 + i), ("P", 5 - i)) for i in range(1, 5)] + [(("T", i), ("D", 5 - i)) for i in range(1, 5)]
        lengths = {"T": 8, "P": 4, "D": 4}
        order = best_order(["D", "P", "T"], pairs, L, lengths)
        count, total, _ = shape(order, pairs, L, lengths)
        self.assertEqual((count, total), (8, 8))

    def test_a_non_canonical_pair_joins_the_shape_only_if_it_crosses_nothing(self):
        L = strands(A="GGAACCA")
        pairs = [(("A", 1), ("A", 6)), (("A", 2), ("A", 5)), (("A", 3), ("A", 4)), (("A", 3), ("A", 7))]
        self.assertEqual(shape(["A"], pairs, L, {"A": 7}), (2, 2, "((()))."))


class OnePerBase(unittest.TestCase):
    def test_a_base_in_two_pairs_keeps_its_canonical_one(self):
        L = strands(A="GA", B="CC")
        pairs = [(("A", 2), ("B", 1)), (("A", 1), ("B", 1))]
        self.assertEqual(one_per_base(pairs, L), [(("A", 1), ("B", 1))])


class Plan(unittest.TestCase):
    rows = [("1ABC", "A", i, "B", 5 - i) for i in range(1, 5)]
    residues = {"1ABC": {"A": [(i, m) for i, m in enumerate(["DG", "DG", "DC", "DC"], 1)],
                         "B": [(i, m) for i, m in enumerate(["DG", "DG", "DC", "DC"], 1)]}}

    def test_a_dna_duplex_is_planned(self):
        jobs, left = plan(self.rows, self.residues, set())
        self.assertEqual([(j[0], j[1]) for j in jobs], [("1ABC", ["A", "B"])])
        self.assertEqual(left, [])

    def test_a_group_with_a_template_drawn_chain_is_left_out(self):
        jobs, left = plan(self.rows, self.residues, {("1ABC", "B")})
        self.assertEqual(jobs, [])
        self.assertEqual(left, [("1ABC_A+B", "a chain is drawn from an R2DT template")])


class Copies(unittest.TestCase):
    # 1EN3: one strand A in the file; operator 2 (a 2-fold) makes its partner.
    pairs = [("1EN3", "A", 1, "2", 4, "1"), ("1EN3", "A", 2, "2", 3, "1")]

    def test_a_2_fold_gives_back_the_chain_a_screw_does_not(self):
        self.assertTrue(two_fold([-1, 0, 0, 10, 0, 1, 0, 0, 0, 0, -1, 4]))
        self.assertFalse(two_fold([0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 5]))

    def test_the_copy_is_a_strand_and_each_pair_is_seen_from_both_sides(self):
        rows = copy_rows(self.pairs, {("1EN3", "2")}, set())
        self.assertEqual(sorted(rows), sorted([("1EN3", "A:2", 1, "A", 4), ("1EN3", "A", 1, "A:2", 4),
                                               ("1EN3", "A:2", 2, "A", 3), ("1EN3", "A", 2, "A:2", 3)]))

    def test_a_self_complementary_strand_and_its_copy_draw_as_one_duplex(self):
        rows = copy_rows([("1EN3", "A", i, "2", 5 - i, "1") for i in (1, 2)], {("1EN3", "2")}, set())
        L = strands(A="GGCC", **{"A:2": "GGCC"})
        pairs = [((a, s), (b, t)) for _, a, s, b, t in rows]
        self.assertEqual(groups(pairs, L), [["A", "A:2"]])
        self.assertEqual(shape(["A", "A:2"], pairs, L, {"A": 4, "A:2": 4})[2], "(((())))")

    def test_not_a_2_fold_or_already_drawn_is_left_alone(self):
        self.assertEqual(copy_rows(self.pairs, set(), set()), [])
        self.assertEqual(copy_rows(self.pairs, {("1EN3", "2")}, {("1EN3", "A")}), [])


if __name__ == "__main__":
    unittest.main()
