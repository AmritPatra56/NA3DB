import test, { after } from "node:test";
import assert from "node:assert";
import { close as close_db } from "./db.js";
import { BROWSE } from "./filters.js";
import { browse_counts, browse_work } from "./search.js";

after(() => close_db());

const TTL = 10 * 60 * 1000;

test("the front page reuses the counts its lists already have (19.20)", async () => {
    let before = browse_work();
    let groups = await browse_counts(Date.now() + 2 * TTL);
    assert.ok(groups.flatMap((g) => g.rows).some((r) => (r.top || r.within) && r.options.length));
    // Only each row and its fixed choices; organisms, ions, ligands and modified bases bring their own.
    let expected = BROWSE.flatMap((g) => g.rows).reduce((n, r) => n + 1 + (r.top || r.within ? 0 : (r.choices ?? []).length), 0);
    assert.equal(browse_work().counted - before.counted, expected);
});

test("visitors arriving together start only one rebuild (19.20)", async () => {
    let later = Date.now() + 4 * TTL;
    let before = browse_work().rebuilds;
    let [a, b, c] = await Promise.all([browse_counts(later), browse_counts(later), browse_counts(later)]);
    assert.equal(browse_work().rebuilds - before, 1);
    assert.equal(a, b);
    assert.equal(b, c);
    await browse_work().building;
});

test("while the numbers are rebuilt, visitors get the old ones at once (19.20)", async () => {
    let old = await browse_counts();
    let before = browse_work().rebuilds;
    let now = Date.now() + 6 * TTL;
    assert.equal(await browse_counts(now), old, "a visitor waited for the rebuild");
    assert.equal(browse_work().rebuilds - before, 1);
    await browse_work().building;
    assert.notEqual(await browse_counts(now), old, "the rebuilt numbers never arrived");
});
