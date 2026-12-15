import test, { after } from "node:test";
import assert from "node:assert";
import { transaction, close } from "./db.js";
import { card_numbers_sql, stored_card_numbers } from "./card_numbers.js";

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

test("stored card numbers read back as the card shows them; a row of nulls is nothing to draw", async () => {
    let got = await rolled_back(async (q) => {
        await q(`INSERT INTO entry (id) VALUES ('ZC01'), ('ZC02'), ('ZC03')`);
        await q(card_numbers_sql("ZC01", { strands: 1, nucleotides: 76, pairs: 27, modified: 14, wc: 21 }));
        await q(card_numbers_sql("ZC02", null));
        return stored_card_numbers(["ZC01", "ZC02", "ZC03"], q);
    });
    assert.deepEqual(got.get("ZC01"), { strands: 1, nucleotides: 76, pairs: 27, modified: 14, wc: 21 });
    assert.equal(got.get("ZC02"), null);
    assert.equal(got.has("ZC02"), true);
    assert.equal(got.has("ZC03"), false, "no row yet: the server works it out");
});

test("filling again replaces the old numbers", async () => {
    let got = await rolled_back(async (q) => {
        await q(`INSERT INTO entry (id) VALUES ('ZC01')`);
        await q(card_numbers_sql("ZC01", { strands: 1, nucleotides: 10, pairs: 2, modified: 0, wc: 2 }));
        await q(card_numbers_sql("ZC01", { strands: 2, nucleotides: 20, pairs: 9, modified: 1, wc: 8 }));
        return stored_card_numbers(["ZC01"], q);
    });
    assert.deepEqual(got.get("ZC01"), { strands: 2, nucleotides: 20, pairs: 9, modified: 1, wc: 8 });
});
