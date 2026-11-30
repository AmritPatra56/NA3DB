import test, { before, after } from "node:test";
import assert from "node:assert";
import { once } from "node:events";
import app from "./server.js";
import { close as close_db, query } from "./db.js";

let base, server, id;

before(async () => {
    server = app.listen(0);
    await once(server, "listening");
    base = `http://localhost:${server.address().port}`;
    id = (await query("SELECT id FROM entry ORDER BY id LIMIT 1")).rows[0].id;
    await query(`INSERT INTO layout_2d VALUES ($1, 'B', 'R2R', 'R2DT test', 10, 20, '[[2, 0, 0], [3, 10, 20]]'),
                                              ($1, 'A', 'B_Val', 'R2DT test', 5, 5, '[[1, 0, 5]]')`, [id]);
});

after(async () => {
    await query("DELETE FROM layout_2d WHERE r2dt = 'R2DT test'");
    server.close();
    await close_db();
});

test("each chain's 2D layout comes back keyed by its label asym_id, in chain order", async () => {
    let res = await fetch(`${base}/api/entries/${id.toLowerCase()}/layout_2d`);
    let body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.pdb_id, id);
    assert.deepEqual(Object.keys(body.chains), ["A", "B"]);
    assert.deepEqual(body.chains.B, { layout: "R2R", r2dt: "R2DT test", width: 10, height: 20,
                                      points: [[2, 0, 0], [3, 10, 20]] });
});

test("an entry with no 2D layout gives no chains", async () => {
    let other = (await query("SELECT id FROM entry WHERE id <> $1 ORDER BY id LIMIT 1", [id])).rows[0].id;
    let body = await (await fetch(`${base}/api/entries/${other}/layout_2d`)).json();

    assert.deepEqual(body.chains, {});
});

test("an unknown entry is a 404", async () => {
    let res = await fetch(`${base}/api/entries/NOPE/layout_2d`);

    assert.equal(res.status, 404);
});
