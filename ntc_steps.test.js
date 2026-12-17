// The NtC table on the structure page (24.59): every step of the model the page draws.
import test, { after } from "node:test";
import assert from "node:assert";
import { transaction, close } from "./db.js";
import { entry_ntc_steps, entry_sequence_tracks } from "./search.js";
import { ntc_step_rows } from "./detail.js";

after(close);

const ROLLBACK = new Error("rollback");

async function rolled_back(work) {
    let result;
    try {
        await transaction(async (q) => { result = await work(q); throw ROLLBACK; });
    } catch (err) {
        if (err !== ROLLBACK) throw err;
    }
    return result;
}

const step = (id, model, pos, comp_1, comp_2, ins_2 = "") =>
    `INSERT INTO ndb_struct_ntc_step (id, entry_id, pdb_model_number, label_asym_id_1, label_seq_id_1, label_comp_id_1,
         label_asym_id_2, label_seq_id_2, label_comp_id_2, auth_asym_id_1, auth_seq_id_1, auth_asym_id_2, auth_seq_id_2,
         pdb_ins_code_1, pdb_ins_code_2)
     VALUES (${id}, 'ZN01', ${model}, 'A', ${pos}, '${comp_1}', 'A', ${pos + 1}, '${comp_2}', 'B', '${pos + 100}', 'B', '${pos + 101}', '', '${ins_2}')`;
const summary = (id, ntc, cana, confal, rmsd, closest) =>
    `INSERT INTO ndb_struct_ntc_step_summary (step_id, entry_id, assigned_ntc, assigned_cana, confal_score,
         cartesian_rmsd_closest_ntc_representative, closest_ntc)
     VALUES (${id}, 'ZN01', '${ntc}', '${cana}', ${confal}, ${rmsd}, '${closest}')`;

test("every step of the first model, in DNATCO's order, named as the file names them", async () => {
    let rows = await rolled_back(async (q) => {
        await q(`INSERT INTO entry (id) VALUES ('ZN01')`);
        for (const sql of [step(1, 1, 1, "G", "C"), step(2, 1, 2, "C", "PSU", "A"), step(3, 2, 1, "G", "C"),
                           summary(1, "AA00", "AAA", 91.4, 0.1736, "AA00"), summary(2, "NANT", "NAN", 0, 0.581, "BB10"),
                           summary(3, "BB00", "BBB", 50, 0.3, "BB00")]) await q(sql);
        return ntc_step_rows(await entry_ntc_steps("zn01", q));
    });
    assert.deepEqual(rows, [
        { key: "step|A 1|A 2", chain: "B", step: "G101 – C102", ntc: "AA00", cana: "AAA", confal: 91, rmsd: 0.174,
          closest: null, ends: ["A 1", "A 2"] },
        { key: "step|A 2|A 3", chain: "B", step: "C102 – PSU103A", ntc: "NANT", cana: "NAN", confal: 0, rmsd: 0.581,
          closest: "BB10", ends: ["A 2", "A 3"] }
    ], "model 2 left out; a step with no class says what it came closest to");
});

// Like 1EN9's DG6-DC7: one step for each alternate position, and one where only the second nucleotide has them.
const alt_step = (id, pos, alt_1, alt_2) =>
    `INSERT INTO ndb_struct_ntc_step (id, entry_id, pdb_model_number, label_asym_id_1, label_seq_id_1, label_comp_id_1,
         label_asym_id_2, label_seq_id_2, label_comp_id_2, auth_asym_id_1, auth_seq_id_1, auth_asym_id_2, auth_seq_id_2,
         label_alt_id_1, label_alt_id_2)
     VALUES (${id}, 'ZN01', 1, 'A', ${pos}, 'DG', 'A', ${pos + 1}, 'DC', 'A', '${pos}', 'A', '${pos + 1}',
             ${alt_1 ? `'${alt_1}'` : "NULL"}, ${alt_2 ? `'${alt_2}'` : "NULL"})`;

test("each alternate position is its own row, named and keyed apart; the sequence map takes alt. A", async () => {
    let [rows, tracks] = await rolled_back(async (q) => {
        await q(`INSERT INTO entry (id) VALUES ('ZN01')`);
        for (const sql of [alt_step(1, 5, null, "A"), alt_step(2, 5, null, "B"),
                           alt_step(3, 6, "C", "C"), alt_step(4, 6, "B", "B"), alt_step(5, 6, "A", "A"),
                           summary(1, "BB00", "BBB", 80, 0.2, "BB00"), summary(2, "BB01", "BBB", 70, 0.3, "BB01"),
                           summary(3, "BA01", "BBB", 60, 0.3, "BA01"), summary(4, "NANT", "NAN", 0, 0.9, "BB01"),
                           summary(5, "BA05", "BBB", 50, 0.4, "BA05")]) await q(sql);
        return [ntc_step_rows(await entry_ntc_steps("ZN01", q)), await entry_sequence_tracks("ZN01", q)];
    });
    assert.deepEqual(rows.map((r) => [r.key, r.step, r.ntc]), [
        ["step|A 5|A 6||A", "DG5 – DC6, DC6 alt. A", "BB00"],
        ["step|A 5|A 6||B", "DG5 – DC6, DC6 alt. B", "BB01"],
        ["step|A 6|A 7|C|C", "DG6 – DC7, alt. C", "BA01"],
        ["step|A 6|A 7|B|B", "DG6 – DC7, alt. B", "NANT"],
        ["step|A 6|A 7|A|A", "DG6 – DC7, alt. A", "BA05"]
    ]);
    assert.deepEqual(rows[0].ends, ["A 5", "A 6"], "the ends stay the nucleotides, for the 1D and 2D");
    let first = (pos) => tracks.steps.find((t) => t.pos_1 === pos).ntc;
    assert.deepEqual([first(5), first(6)], ["BB00", "BA05"], "alt. A comes first, whatever DNATCO's order");
});

test("an entry with no NtC steps has an empty table", async () => {
    assert.deepEqual(ntc_step_rows(await entry_ntc_steps("ZZZZ")), []);
});
