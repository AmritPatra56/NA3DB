// Same sequence on the full archive (18.23): a ribosome chain shares its sequence with ~200
// others, and comparing all of them on each visit ran past the 15 s limit. Each chain's
// length, nucleotides modelled and confal are stored at load, so the table and its best model
// come at once; the comparisons are asked for after, a page of rows at a time.
import test, { after } from "node:test";
import assert from "node:assert";
import { transaction, close } from "./db.js";
import { sequence_index, same_sequence, same_sequence_summaries, same_sequence_members, chain_tracks, mean_confal } from "./search.js";

after(() => close());

const ROLLBACK = new Error("rollback");
const IDS = ["ZZ21", "ZZ22", "ZZ23", "ZZ24", "ZZ25"];

async function with_group(work) {
    let result;
    try {
        await transaction(async (q) => {
            await insert_group(q);
            await sequence_index(q, Infinity); // build the index from this transaction's rows
            result = await work(q);
            throw ROLLBACK;
        });
    } catch (err) {
        if (err !== ROLLBACK) throw err;
    }
    return result;
}

// [entry, model, seq_1, alt_1, ntc, confal]: steps of chain A, from nucleotide seq_1 to seq_1 + 1.
const STEPS = [
    ["ZZ21", 1, 1, null, "AA00", 60], ["ZZ21", 1, 2, null, "AA00", 70], ["ZZ21", 1, 3, null, "NANT", 10],
    ["ZZ22", 1, 1, null, "AA00", 50], ["ZZ22", 1, 1, "B", "AA00", 99], ["ZZ22", 1, 2, null, "AA00", 51],
    ["ZZ22", 1, 3, null, "AA00", null],
    ["ZZ24", 1, 1, null, "AA00", 90], ["ZZ24", 1, 2, null, "AA00", 91], ["ZZ24", 1, 3, null, "AA00", 92],
    ["ZZ24", 2, 1, null, "AA00", 0]
];

async function insert_group(q) {
    for (const id of IDS) {
        let seq = id === "ZZ25" ? "GGCC" : "GGCA";
        await q(`INSERT INTO entry (id) VALUES ($1)`, [id]);
        await q(`INSERT INTO entity (id, entry_id, type) VALUES ('1', $1, 'polymer')`, [id]);
        await q(`INSERT INTO entity_poly (entity_id, entry_id, type, pdbx_seq_one_letter_code_can)
                 VALUES ('1', $1, 'polyribonucleotide', $2)`, [id, seq]);
        await q(`INSERT INTO struct_asym (id, entry_id, entity_id) VALUES ('A', $1, '1')`, [id]);
        for (let n = 1; n <= 4; n++) {
            await q(`INSERT INTO pdbx_poly_seq_scheme (id, asym_id, entry_id, entity_id, seq_id, mon_id, pdb_strand_id, auth_mon_id, pdb_seq_num)
                     VALUES ((SELECT coalesce(max(id), 0) + 1 FROM pdbx_poly_seq_scheme), 'A', $1, '1', $2, $3, 'A', $4, $2)`,
                    [id, n, seq[n - 1], id === "ZZ22" && n === 4 ? null : seq[n - 1]]);
        }
    }
    let step = 0;
    for (const [entry, model, seq_1, alt, ntc, confal] of STEPS) {
        step++;
        await q(`INSERT INTO ndb_struct_ntc_step (id, entry_id, pdb_model_number, label_asym_id_1, label_asym_id_2,
                                                  label_seq_id_1, label_seq_id_2, label_alt_id_1, label_alt_id_2)
                 VALUES ($1, $2, $3, 'A', 'A', $4, $4 + 1, $5, $5)`, [step, entry, model, seq_1, alt]);
        await q(`INSERT INTO ndb_struct_ntc_step_summary (step_id, entry_id, assigned_ntc, confal_score)
                 VALUES ($1, $2, $3, $4)`, [step, entry, ntc, confal]);
    }
    // What db/load_cif.py does for each loaded entry.
    await q(`INSERT INTO chain_numbers SELECT * FROM chain_numbers_calc WHERE entry_id = ANY($1)`, [IDS]);
}

test("a chain's stored confal is the mean the comparison takes from its steps", async () => {
    let { stored, counted } = await with_group(async (q) => {
        let r = await q(`SELECT entry_id, asym_id, confal FROM chain_numbers WHERE entry_id = ANY($1)`, [IDS]);
        let tracks = await chain_tracks(IDS.map((entry) => ({ entry, label: "A" })), q);
        return {
            stored: Object.fromEntries(r.rows.map((x) => [x.entry_id, x.confal])),
            counted: Object.fromEntries(IDS.map((id) => [id, mean_confal(tracks.get(`${id} A`).steps)]))
        };
    });
    // ZZ21: NANT left out; ZZ22: first alternate, no-confal step left out, 50.5 rounds up; ZZ24: model 2 left out.
    assert.deepEqual(counted, { ZZ21: 65, ZZ22: 51, ZZ23: null, ZZ24: 91, ZZ25: null });
    for (const id of IDS) assert.equal(stored[id] ?? null, counted[id], id);
});

test("a chain's stored length and nucleotides modelled are what its residues say", async () => {
    let { chains } = await with_group((q) => same_sequence_members([{ entry: "ZZ22", entity: "1" }], q));
    assert.deepEqual(chains, [{ entry: "ZZ22", entity: "1", label: "A", auth: "A", seen: 3, length: 4, confal: 51 }]);
});

test("same sequence lists every entry, compares none, and picks the best model from all", async () => {
    let [group] = await with_group((q) => same_sequence("ZZ21", q));
    assert.deepEqual(group.entries.map((e) => e.entry), ["ZZ21", "ZZ22", "ZZ23", "ZZ24"]);
    let chain = (id) => group.entries.find((e) => e.entry === id).chains[0];
    for (const id of ["ZZ21", "ZZ22", "ZZ23", "ZZ24"]) assert.equal(chain(id).summary, null, id);
    assert.equal(chain("ZZ24").confal, 91, "from the stored confal");
    assert.equal(group.best, "ZZ24:A");
    assert.equal(group.ref, "ZZ21:A");
});

test("the rest are compared on asking, only chains with the same sequence", async () => {
    let got = await with_group((q) => same_sequence_summaries("ZZ21:A", ["ZZ23:A", "ZZ24:A", "ZZ25:A", "ZZ99:A"], q));
    assert.deepEqual(Object.keys(got).sort(), ["ZZ23:A", "ZZ24:A"]);
    assert.ok(got["ZZ24:A"].verdict && got["ZZ24:A"].headline);
});
