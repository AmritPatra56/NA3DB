// Finding, in the annotation the browser just computed, the pair a table row
// in the page is pointing at.
//
// The two sides name the same residues differently. NA3DB's rows carry
// `at: [[chain, res], [chain, res]]`, where res is the component and the
// author number run together ("DG3"), which is how the pictures and the
// tables have always written them. The annotation carries a Residue of its
// own, with the parts apart. This maps one onto the other, and nothing else
// in the app has to know that the two sides differ.

/** "A" + "DG" + "3" -> "A:DG3", the one spelling both sides are compared in. */
export function residueKey(chain, comp, seq) {
    return `${chain ?? ""}:${comp ?? ""}${seq ?? ""}`;
}

/** The same, for a residue as the annotation gives it. */
export function annotationKey(residue) {
    return residueKey(residue?.auth_asym_id ?? residue?.label_asym_id,
                      residue?.label_comp_id,
                      residue?.auth_seq_id ?? residue?.label_seq_id);
}

/** The same, for one end of a row's `at`. */
export const rowKeyOf = ([chain, res]) => `${chain}:${res}`;

/**
 * The annotation's pair for a row, or null.
 *
 * Unordered: the table may write a pair either way round, and for a
 * symmetry mate NApair itself swaps the ends. A pair matches when its two
 * residues are the row's two residues, whichever way they are given.
 *
 * Models matter. An NMR ensemble has the same pair in every model, so the
 * model on screen decides which one the viewer is asked to open; without
 * that the first model's pair would be shown over the twentieth model's
 * coordinates.
 */
export function findPair(basePairs, at, model = null) {
    if (!Array.isArray(at) || at.length !== 2) return null;
    const want = at.map(rowKeyOf).sort().join("|");
    const matches = (basePairs ?? []).filter((p) => {
        if (model !== null && p.model !== model) return false;
        return [annotationKey(p.residue_1), annotationKey(p.residue_2)].sort().join("|") === want;
    });
    // More than one only when a pair is annotated twice (two alt locations,
    // say). The first is the one the table's first row stands for.
    return matches[0] ?? null;
}
