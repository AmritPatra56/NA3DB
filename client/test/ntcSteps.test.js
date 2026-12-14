import { expect, test } from "vitest";
import { anchorAtoms, ntcSteps, puckerTier, readLoop } from "../src/viewer/ntcSteps.js";

// Three residues of one chain: two steps, with no phosphate on the first
// residue, which is what a 5' terminus looks like and used to cost it a
// step. C5' is the anchor now, and every nucleotide has one.
const CIF = `data_TEST
loop_
_ndb_struct_ntc_step.id
_ndb_struct_ntc_step.name
_ndb_struct_ntc_step.PDB_model_number
_ndb_struct_ntc_step.label_comp_id_1
_ndb_struct_ntc_step.label_comp_id_2
_ndb_struct_ntc_step.auth_asym_id_1
_ndb_struct_ntc_step.auth_seq_id_1
_ndb_struct_ntc_step.auth_asym_id_2
_ndb_struct_ntc_step.auth_seq_id_2
_ndb_struct_ntc_step.PDB_ins_code_1
_ndb_struct_ntc_step.PDB_ins_code_2
1 test_A_DG_1_DC_2 1 DG DC A 1 A 2 . .
2 test_A_DC_2_DG_3 1 DC DG A 2 A 3 . .
#
loop_
_ndb_struct_ntc_step_summary.step_id
_ndb_struct_ntc_step_summary.assigned_CANA
_ndb_struct_ntc_step_summary.assigned_NtC
_ndb_struct_ntc_step_summary.confal_score
_ndb_struct_ntc_step_summary.cartesian_rmsd_closest_NtC_representative
_ndb_struct_ntc_step_summary.closest_step_golden
1 AAA AA00 78 0.187 344d_A_DC_2_DG_3
2 BBB BB00 41 0.402 1bna_A_DC_3_DG_4
#
loop_
_ndb_struct_sugar_step_parameters.step_id
_ndb_struct_sugar_step_parameters.P_1
_ndb_struct_sugar_step_parameters.tau_1
_ndb_struct_sugar_step_parameters.Pn_1
_ndb_struct_sugar_step_parameters.P_2
_ndb_struct_sugar_step_parameters.tau_2
_ndb_struct_sugar_step_parameters.Pn_2
1 12.8 40.5 C3end 15.6 44.3 C3end
2 15.6 44.3 C3end 150.2 38.1 C2end
#
loop_
_atom_site.group_PDB
_atom_site.label_atom_id
_atom_site.label_alt_id
_atom_site.label_comp_id
_atom_site.pdbx_PDB_ins_code
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
_atom_site.auth_seq_id
_atom_site.auth_asym_id
_atom_site.pdbx_PDB_model_num
ATOM N9  . DG . 0.0 0.0 0.0 1 A 1
ATOM C5' . DG . 0.0 5.0 0.0 1 A 1
ATOM P   . DC . 6.0 0.0 0.0 2 A 1
ATOM N1  . DC . 1.0 1.0 0.0 2 A 1
ATOM C5' . DC . 6.0 5.0 0.0 2 A 1
ATOM P   . DG . 12.0 0.0 0.0 3 A 1
ATOM N9  . DG . 2.0 2.0 0.0 3 A 1
ATOM C5' . DG . 12.0 5.0 0.0 3 A 1
ATOM C5' . DG . 99.0 99.0 99.0 3 A 2
#
`;

test("a loop comes back as its tags and rows", () => {
    const { tags, rows } = readLoop(CIF, "_ndb_struct_ntc_step_summary.");
    expect(tags).toContain("_ndb_struct_ntc_step_summary.assigned_NtC");
    expect(rows).toHaveLength(2);
    expect(rows[1][2]).toBe("BB00");
});

test("the anchor atoms are C5' and the glycosidic nitrogen", () => {
    const atoms = anchorAtoms(CIF, 1);
    // A purine answers on N9 and a pyrimidine on N1, so one lookup serves both.
    expect(atoms.get("A|1|").base).toEqual([0, 0, 0]);
    expect(atoms.get("A|2|").base).toEqual([1, 1, 0]);
    // The 5' terminus has no phosphate and does not need one.
    expect(atoms.get("A|1|")["C5'"]).toEqual([0, 5, 0]);
    // Model 2's atom is not model 1's.
    expect(atoms.get("A|3|")["C5'"]).toEqual([12, 5, 0]);
});

test("a step carries its NtC, confal and golden step, and runs C5' to C5'", () => {
    const { steps } = ntcSteps(CIF, 1);
    expect(steps).toHaveLength(2);
    expect(steps[0]).toMatchObject({ ntc: "AA00", cana: "AAA", confal: 78, golden: "344d_A_DC_2_DG_3" });
    expect(steps[1].from).toEqual([6, 5, 0]);
    expect(steps[1].to).toEqual([12, 5, 0]);
    expect(steps[1].label).toBe("A/DC2 → A/DG3");
});

test("a 5' terminus keeps its step, having a C5' like every other residue", () => {
    const { steps, unplaceable } = ntcSteps(CIF, 1);
    expect(steps[0].from).toEqual([0, 5, 0]);
    expect(unplaceable).toBe(0);
});

test("a spur runs from the base across the sugar to C5'", () => {
    const { spurs } = ntcSteps(CIF, 1);
    expect(spurs.map((s) => s.seq)).toEqual(["1", "2", "3"]);
    expect(spurs[0]).toMatchObject({ pn: "C3end", tier: "north", from: [0, 0, 0], to: [0, 5, 0] });
    // Residue 2 is named by both steps and they agree; the first writing wins.
    expect(spurs[1].p).toBe(15.6);
    expect(spurs[2]).toMatchObject({ pn: "C2end", tier: "south" });
});

test("the wheel is three tiers, with the shallow crossings called out", () => {
    expect(["C3end", "C4exo", "C2exo"].map(puckerTier)).toEqual(["north", "north", "north"]);
    expect(["C2end", "C1exo", "C3exo"].map(puckerTier)).toEqual(["south", "south", "south"]);
    expect(["O4end", "C4end", "O4exo", "C1end"].map(puckerTier)).toEqual(["other", "other", "other", "other"]);
    expect(puckerTier(null)).toBe("other");
});

test("steps join into one run along a chain, and break where an anchor is missing", () => {
    const { runs } = ntcSteps(CIF, 1);
    expect(runs).toHaveLength(1);
    expect(runs[0].map((s) => s.id)).toEqual(["1", "2"]);

    // Take C5' away from the middle residue and the chain is cut in two,
    // with neither step drawable through the gap.
    const gapped = CIF.replace("ATOM C5' . DC . 6.0 5.0 0.0 2 A 1\n", "");
    const { runs: cut, unplaceable } = ntcSteps(gapped, 1);
    expect(cut).toHaveLength(0);
    expect(unplaceable).toBe(2);
});
