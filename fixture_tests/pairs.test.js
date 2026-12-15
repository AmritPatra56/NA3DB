// NApair's base pairs, on the made-up entries in db/fixtures/napair.
// deploy/check.sh loads them, runs this file, then takes them out: the other tests expect only the 120 seed entries.
// By hand: python3 db/load_test_fixtures.py; node --env-file=../interface/.env.test --test fixture_tests/*.test.js;
//          python3 db/load_test_fixtures.py --remove
import test, { before, after } from "node:test";
import assert from "node:assert";
import { once } from "node:events";
import app from "../server.js";
import { close, query } from "../db.js";

let server;
let base;

before(async () => {
    let loaded = (await query("SELECT count(*)::int n FROM entry WHERE id IN ('ZZP1', 'ZZP2', 'ZZP3')")).rows[0].n;
    assert.equal(loaded, 3, "load the fixtures first: python3 db/load_test_fixtures.py");
    server = app.listen(0);
    await once(server, "listening");
    base = `http://localhost:${server.address().port}`;
});

after(async () => {
    server.close();
    await close();
});

const get = async (path) => (await fetch(base + path)).json();
const pairs = async (id, extra = "") => (await get(`/api/entries/${id}/base_pairs${extra}`)).pairs
    .map((p) => `${p.res_1}-${p.res_2} ${p.family}`);

test("the pairs are NApair's, and an old ?source=fr3d link gets the same (FR3D dropped in 12.19)", async () => {
    let napair = ["G101-C108 cWW", "G102-U107 cWW", "A104-PSU105 tWW", "G106-C103 cWW"];
    assert.deepEqual(await pairs("ZZP1"), napair);
    assert.deepEqual(await pairs("ZZP1", "?source=fr3d"), napair);
    assert.equal((await get("/api/entries/ZZP1/arcs")).pairs.length, 4);
});

test("an entry NApair found no pairs in shows none", async () => {
    assert.deepEqual(await pairs("ZZP3"), [], "like 470D");
    assert.equal((await pairs("ZZP2")).length, 2);

    let page = await get("/api/entries/ZZP3/pairs");
    assert.equal(page.base_pairs, null, "the page says there are no pairs");
    assert.ok(!JSON.stringify(page).toLowerCase().includes("fr3d"), "nothing points to FR3D");
});

test("NApair's CSV adds each pair's class and NAPASCO score, from its first annotation (12.12)", async () => {
    let csv = await (await fetch(base + "/api/entries/ZZP1/base_pairs?format=csv")).text();
    assert.equal(csv, "chain_1,res_1,chain_2,res_2,family,kind,class,sub_class,napasco,rating,rmsd,nearest\n"
        + "R,G101,R,C108,cWW,wc,cWW_G-C,cWW_G-C_1,81.2,preferred,0.214,1dc0_B_DG_18_1_555_A_DC_7_1_555\n"
        + "R,G102,R,U107,cWW,gu,cWW_G-U,cWW_G-U_1,22.45,of_concern,0.913,1cw0_M_DG_309_1_555_O_DT_354_1_555\n"
        + "R,A104,R,PSU105,tWW,nc,tWW_A-U,tWW_A-U_1,15.3,of_concern,1.12,1s72_0_A_2301_1_555_0_U_2306_1_555\n"
        + "R,G106,R,C103,cWW,wc,cWW_G-C,cWW_G-C_1,,not_applicable,,\n");
    let rows = (await get("/api/entries/ZZP1/pairs")).base_pairs.rows;
    assert.equal(rows.length, 4, "every pair, the canonical ones too");
    assert.deepEqual(rows.map((r) => [r.pair, r.rating, r.nearest]),
                     [["G101 – C108", "preferred", "1DC0 B DG18 – A DC7"], ["G102 – U107", "of_concern", "1CW0 M DG309 – O DT354"],
                      ["A104 – PSU105", "of_concern", "1S72 0 A2301 – 0 U2306"], ["G106 – C103", "not_applicable", null]]);
});

test("the dot-bracket export has NApair's pairs", async () => {
    let dbn = (id) => get(`/api/export/dbn?entry_id=${id}`);
    assert.equal((await dbn("ZZP1")).text, ">ZZP1|Chain R\nGGCAUGUCA\n(((..))).\n");
    assert.equal((await dbn("ZZP3")).text, ">ZZP3|Chain A\nAU\n..\n", "NApair ran and found nothing: dots only");
});

test("NAPASCO comes with NApair's pairs only: totals as NApair counts them, every model of an ensemble", async () => {
    let one = await get("/api/entries/ZZP1/pairs");
    assert.deepEqual(one.napasco, { score: 46.76, pairs: 4, preferred: 2, of_concern: 2, not_applicable: 1,
                                    unpaired: 1, shown: null, range: null,
                                    unpaired_at: [{ at: "A 9", chain: "R", res: "A108A" }], models: [] },
                     "4 pairs, 5 annotations; the unpaired one is the insertion code, keyed so the views can light it (13.1)");
    let two = (await get("/api/entries/ZZP2/pairs")).napasco;
    assert.deepEqual(two.models.map((m) => [m.model, m.score, m.pairs, m.preferred, m.of_concern]),
                     [[1, 80.75, 2, 2, 0], [2, 25.1, 1, 0, 1]]);
    assert.deepEqual([two.shown, two.range], [{ model: 1, pairs: 2, unpaired: 0 }, { min: 1, max: 2 }],
                     "an ensemble counts the model it draws, with the range across models (20.7)");
    assert.equal((await get("/api/entries/ZZP3/pairs")).napasco, null, "no NApair pairs, no score");
    assert.equal((await get("/api/entries/ZZP2/pairs")).base_pairs.model, 1, "the section says which model it shows");
});

test("the NAPASCO filter and sorts use NApair's score, and entries without one come last both ways", async () => {
    let ids = async (q) => (await get(`/api/entries?per_page=200&${q}`)).results.map((r) => r.pdb_id)
        .filter((id) => id.startsWith("ZZP"));
    assert.deepEqual(await ids("napasco_min=50"), ["ZZP2"]);
    assert.deepEqual(await ids("napasco_min=40&napasco_max=50"), ["ZZP1"]);
    assert.deepEqual(await ids("sort=napasco_desc"), ["ZZP2", "ZZP1", "ZZP3"]);
    assert.deepEqual(await ids("sort=napasco_asc"), ["ZZP1", "ZZP2", "ZZP3"]);
    let card = (await get("/api/entries?entry_id=ZZP1")).results.find((r) => r.pdb_id === "ZZP1")?.card;
    assert.equal(card?.find((c) => c.key === "napasco_score")?.value, "46.76");
});

test("the arcs and the sequence map carry NApair's bands, from the same scores as the CSV (12.13)", async () => {
    let arcs = await get("/api/entries/ZZP1/arcs");
    assert.deepEqual(arcs.pairs.map((p, k) => [p[3].split(" · ")[0], arcs.bands[k]]),
                     [["R:G101 – R:C108", "band4"], ["R:G102 – R:U107", "band1"],
                      ["R:A104 – R′:PSU105", "band1"], ["R:G106 – R:C103", "unscored"]]);
    let page = (await get("/api/entries/ZZP1/pairs")).arc_view.arcs;
    assert.deepEqual(page.each.map((e) => e.band).sort(), ["band1", "band1", "band4", "unscored"]);
    let map = await get("/api/entries/ZZP1/sequence_map");
    assert.deepEqual(map.rows.flatMap((r) => r.pairs.map((p, k) => `${p} ${r.bands[k]}`)).sort(),
                     ["0,7 band4", "1,6 band1", "2,5 unscored", "3,14 band1", "4,13 band1"],
                     "A104 pairs with the copy R′, and the 2-fold copy's A104 with PSU105 (16.5)");
});
