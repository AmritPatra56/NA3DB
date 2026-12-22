// The search cards' pair numbers (24.3, migration 034) on the made-up entries with pairs.
import test, { before, after } from "node:test";
import assert from "node:assert";
import { once } from "node:events";
import app from "../server.js";
import { close, query } from "../db.js";
import { card_numbers_of, card_numbers_sql } from "../card_numbers.js";
import { entry_contents, entry_residues, entry_base_pairs, entry_assemblies } from "../search.js";
import { arc_views, arc_summary } from "../detail.js";

const IDS = ["ZZP1", "ZZP2", "ZZP3"];
let server;
let base;

before(async () => {
    let loaded = (await query("SELECT count(*)::int n FROM entry WHERE id = ANY($1)", [IDS])).rows[0].n;
    assert.equal(loaded, 3, "load the fixtures first: python3 db/load_test_fixtures.py");
    await query("DELETE FROM card_numbers WHERE entry_id = ANY($1)", [IDS]);
    server = app.listen(0);
    await once(server, "listening");
    base = `http://localhost:${server.address().port}`;
});

after(async () => {
    await query("DELETE FROM card_numbers WHERE entry_id = ANY($1)", [IDS]);
    server.close();
    await close();
});

const card_arcs = async (id) =>
    (await (await fetch(`${base}/api/entries?entry_id=${id}`)).json()).results[0].arcs;

test("an entry with no stored row gets its numbers worked out, as before", async () => {
    let worked = await card_numbers_of("ZZP1");
    assert.ok(worked && worked.pairs > 0, "ZZP1 has pairs");
    assert.deepEqual(await card_arcs("ZZP1"), worked);
});

test("the fill stores what working them out gives, and the card reads the row", async () => {
    for (const id of IDS) await query(card_numbers_sql(id, await card_numbers_of(id)));
    for (const id of IDS) assert.deepEqual(await card_arcs(id), await card_numbers_of(id), id);

    await query(card_numbers_sql("ZZP2", { strands: 9, nucleotides: 9, pairs: 9, modified: 9, wc: 9 }));
    assert.deepEqual(await card_arcs("ZZP2"), { strands: 9, nucleotides: 9, pairs: 9, modified: 9, wc: 9 });
});

test("the short read gives the numbers of the structure page's own arcs (26.6)", async () => {
    for (const id of IDS) {
        let [contents, residues, pairs, assemblies] = await Promise.all([
            entry_contents(id), entry_residues(id), entry_base_pairs(id), entry_assemblies(id)]);
        assert.deepEqual(await card_numbers_of(id),
                         arc_summary(arc_views(contents.entities, residues, pairs, assemblies, "").au), id);
    }
});
