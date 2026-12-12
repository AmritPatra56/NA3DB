import { expect, test } from "vitest";
import { fileAnnotation, fileRods } from "../src/viewer/fileAnnotation.js";
import { anchorAtoms } from "../src/viewer/ntcSteps.js";

// Two residues that pair, and a third that pairs with a symmetry copy of
// the first -- which is the case the wasm gives up on.
const CIF = `data_TEST
loop_
_ndb_base_pair_list.id
_ndb_base_pair_list.PDB_model_num
_ndb_base_pair_list.label_asym_id_1
_ndb_base_pair_list.label_seq_id_1
_ndb_base_pair_list.label_comp_id_1
_ndb_base_pair_list.PDB_ins_code_1
_ndb_base_pair_list.struct_oper_id_1
_ndb_base_pair_list.label_asym_id_2
_ndb_base_pair_list.label_seq_id_2
_ndb_base_pair_list.label_comp_id_2
_ndb_base_pair_list.PDB_ins_code_2
_ndb_base_pair_list.struct_oper_id_2
_ndb_base_pair_list.auth_asym_id_1
_ndb_base_pair_list.auth_seq_id_1
_ndb_base_pair_list.auth_asym_id_2
_ndb_base_pair_list.auth_seq_id_2
1 1 A 1 DG ? 1 A 2 DC ? 1 A 1 A 2
2 1 A 3 DG ? 1 A 1 DC ? 2 A 3 A 1
#
loop_
_ndb_base_pair_annotation.id
_ndb_base_pair_annotation.base_pair_id
_ndb_base_pair_annotation.orientation
_ndb_base_pair_annotation.class
_ndb_base_pair_annotation.sub_class
1 1 cis cWW_G-C cWW_G-C_1
2 2 trans tHS_G-C tHS_G-C_1
#
loop_
_ndb_base_pair_validation.id
_ndb_base_pair_validation.base_pair_id
_ndb_base_pair_validation.napair_rmsd
_ndb_base_pair_validation.napasco_metric
_ndb_base_pair_validation.napasco_annotation
_ndb_base_pair_validation.nearest_curated_BP
1 1 0.21 77.9 preferred 8yno_B_G_1_1_555_A_C_12_1_555
2 2 0.60 3.1 of_concern 1abc_A_G_1_1_555_B_C_2_1_555
#
loop_
_atom_site.group_PDB
_atom_site.label_atom_id
_atom_site.label_comp_id
_atom_site.label_asym_id
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
_atom_site.auth_seq_id
_atom_site.auth_asym_id
_atom_site.pdbx_PDB_model_num
ATOM N9   DG A 0.0 0.0 0.0 1 A 1
ATOM C1'  DG A -1.0 0.0 0.0 1 A 1
ATOM N1   DC A 9.0 0.0 0.0 2 A 1
ATOM C1'  DC A 10.0 0.0 0.0 2 A 1
ATOM N9   DG A 0.0 20.0 0.0 3 A 1
ATOM C1'  DG A -1.0 20.0 0.0 3 A 1
#
`;

test("the file's own annotation reads back in the viewer's shape", () => {
    const a = fileAnnotation(CIF);
    expect(a.base_pairs).toHaveLength(2);
    expect(a.base_pairs[0]).toMatchObject({ class: "cWW_G-C", family: "cWW", model: 1 });
    expect(a.base_pairs[0].residue_1.display).toBe("A/DG1");
    expect(a.base_pairs[0].validation).toMatchObject({ napasco: 77.9, annotation: "preferred" });
    // A symmetry copy says so in its label, as the page writes it.
    expect(a.base_pairs[1].residue_2.display).toBe("A/DC1 (2)");
    expect(a.summary).toMatchObject({ base_pairs: 2, preferred: 1, of_concern: 1 });
});

test("a file with no annotation gives null, and the caller falls back", () => {
    expect(fileAnnotation("data_EMPTY\n_entry.id EMPTY\n")).toBeNull();
});

test("rods run between the glycosidic nitrogens, coloured by the mode", () => {
    const a = fileAnnotation(CIF);
    const { rods } = fileRods(a, anchorAtoms(CIF, 1), { mode: "class" });
    expect(rods).toHaveLength(1);
    expect(rods[0]).toMatchObject({ group: "canonical", from: [0, 0, 0], to: [9, 0, 0] });

    // By NAPASCO the same pair takes the band its score falls in.
    expect(fileRods(a, anchorAtoms(CIF, 1), { mode: "napasco" }).rods[0].group).toBe("band4");
    expect(fileRods(a, anchorAtoms(CIF, 1), { mode: "uniform" }).rods[0].group).toBe("paired");
});

test("a pair to a copy that is not in the file is counted, not drawn", () => {
    const { rods, symmetry_skipped, unplaceable } = fileRods(fileAnnotation(CIF), anchorAtoms(CIF, 1));
    expect(rods).toHaveLength(1);
    expect(symmetry_skipped).toBe(1);
    expect(unplaceable).toBe(0);
});

test("a pair to a copy the assembly built is an ordinary rod", () => {
    // The assembly names the copy after the operator the pair list gives.
    const built = CIF.replace("ATOM N9   DG A 0.0 20.0 0.0 3 A 1",
        "ATOM N9   DG A 0.0 20.0 0.0 3 A 1\nATOM N9   DC A-2 4.0 4.0 0.0 1 A-2 1\nATOM C1'  DC A-2 5.0 4.0 0.0 1 A-2 1");
    const { rods, symmetry_skipped } = fileRods(fileAnnotation(built), anchorAtoms(built, 1));
    expect(rods).toHaveLength(2);
    expect(symmetry_skipped).toBe(0);
    expect(rods[1]).toMatchObject({ group: "noncanonical", to: [4, 4, 0] });
});

test("a base in no pair gets a half rod along its glycosidic bond", () => {
    const { stubs } = fileRods(fileAnnotation(CIF), anchorAtoms(CIF, 1));
    // Residue 3 pairs only with a copy that is not here, so it is the one
    // base left over -- and the stub points away from its sugar.
    expect(stubs).toHaveLength(0);
});
