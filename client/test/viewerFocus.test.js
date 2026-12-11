import { describe, expect, test } from "vitest";
import { annotationKey, findPair, residueKey } from "../src/viewer/focus.js";

// The two sides name residues differently: NA3DB's rows carry chain and
// "comp + author number" run together, the annotation carries the parts
// apart. Everything here is about those meeting.
const pair = (model, a, b) => ({
    annotation_id: `${model}:${a.c}${a.n}-${b.c}${b.n}`, model,
    residue_1: { auth_asym_id: a.c, label_comp_id: a.r, auth_seq_id: a.n },
    residue_2: { auth_asym_id: b.c, label_comp_id: b.r, auth_seq_id: b.n }
});

const PAIRS = [
    pair(1, { c: "A", r: "DG", n: "3" }, { c: "B", r: "DC", n: "18" }),
    pair(1, { c: "A", r: "G", n: "10" }, { c: "B", r: "C", n: "11" }),
    pair(2, { c: "A", r: "DG", n: "3" }, { c: "B", r: "DC", n: "18" })
];

test("a residue reads the same from either side", () => {
    expect(residueKey("A", "DG", "3")).toBe("A:DG3");
    expect(annotationKey(PAIRS[0].residue_1)).toBe("A:DG3");
    // Label ids when a file has no author numbering.
    expect(annotationKey({ label_asym_id: "C", label_comp_id: "U", label_seq_id: "7" })).toBe("C:U7");
});

describe("finding the row's pair in the annotation", () => {
    test("by its two residues", () => {
        expect(findPair(PAIRS, [["A", "DG3"], ["B", "DC18"]])?.annotation_id).toBe("1:A3-B18");
    });

    test("either way round, since a table may write a pair from either end", () => {
        expect(findPair(PAIRS, [["B", "DC18"], ["A", "DG3"]])?.annotation_id).toBe("1:A3-B18");
    });

    test("in the model on screen, so an ensemble opens the pair being shown", () => {
        expect(findPair(PAIRS, [["A", "DG3"], ["B", "DC18"]], 2)?.model).toBe(2);
        expect(findPair(PAIRS, [["A", "DG3"], ["B", "DC18"]], 1)?.model).toBe(1);
    });

    test("and null rather than a wrong pair when nothing matches", () => {
        expect(findPair(PAIRS, [["A", "DG3"], ["B", "DC17"]])).toBeNull();
        expect(findPair(PAIRS, [["A", "DG3"], ["B", "DC18"]], 9)).toBeNull();
        expect(findPair([], [["A", "DG3"], ["B", "DC18"]])).toBeNull();
        expect(findPair(PAIRS, null)).toBeNull();
    });
});
