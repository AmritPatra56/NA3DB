// The slow spots of 26.6: a search that finds nothing, and the first visit to a big entry.
import test, { after } from "node:test";
import assert from "node:assert";
import { query, close, transaction } from "./db.js";
import { COLUMNS } from "./filters.js";
import { entry_contents } from "./search.js";
import { vocabulary, warm_vocabulary } from "./suggest.js";

after(() => close());

const ROLLBACK = new Error("rollback");

const scans = (node) => [node, ...(node.Plans ?? []).flatMap(scans)];

test("a structure's molecules read each table once, not once per molecule", async () => {
    // The entry with the most molecules shows a per-molecule look-up best.
    let { entry_id: id, n } = (await query(`SELECT entry_id, count(*)::int AS n FROM entity
                                             GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 1`)).rows[0];
    assert.ok(n > 2, `${id} has ${n} molecules`);
    let sql = [];
    let contents = await entry_contents(id, (text, values) => { sql.push([text, values]); return query(text, values); });
    assert.equal(contents.entities.length, n);

    let [text, values] = sql.find(([t]) => t.includes("struct_ref"));
    let plan = (await query(`EXPLAIN (ANALYZE, FORMAT JSON) ${text}`, values)).rows[0]["QUERY PLAN"][0].Plan;
    let tables = scans(plan).filter((s) => s["Relation Name"]);
    assert.ok(tables.length >= 8, "every table of the query is in the plan");
    for (const s of tables) assert.ok(s["Actual Loops"] <= 1, `${s["Relation Name"]} read ${s["Actual Loops"]} times`);
});

test("the chain count is the entry's polymer chains, and 0 for an entry with none", async () => {
    // Made-up entries, rolled back: the seed has no chains.
    let counts = null;
    await transaction(async (q) => {
        await q(`INSERT INTO entry (id) VALUES ('ZS01'), ('ZS02')`);
        await q(`INSERT INTO entity (id, entry_id, type) VALUES ('1', 'ZS01', 'polymer'), ('2', 'ZS01', 'polymer'),
                                                                ('3', 'ZS01', 'non-polymer'), ('1', 'ZS02', 'water')`);
        await q(`INSERT INTO struct_asym (id, entry_id, entity_id) VALUES
                 ('A', 'ZS01', '1'), ('B', 'ZS01', '1'), ('C', 'ZS01', '2'), ('D', 'ZS01', '3'), ('A', 'ZS02', '1')`);
        let { select } = COLUMNS.find((c) => c.key === "chain_count");
        counts = (await q(`SELECT e.id, ${select} AS n FROM entry e WHERE e.id IN ('ZS01', 'ZS02') ORDER BY 1`)).rows;
        throw ROLLBACK;
    }).catch((err) => { if (err !== ROLLBACK) throw err; });
    assert.deepEqual(counts, [{ id: "ZS01", n: 3 }, { id: "ZS02", n: 0 }]);
});

test("the word list counts entries, and once warm a search that finds nothing does not build it", async () => {
    await warm_vocabulary();
    let asked = [];
    let { words } = await vocabulary((text, values) => { asked.push(text); return query(text, values); });
    assert.deepEqual(asked, []);

    let slow = (await query(`SELECT w, count(DISTINCT id)::int AS n
                               FROM (SELECT id, regexp_split_to_table(
                                         prose || ' ' || regexp_replace(lower(coalesce(entities, '') || ' ' || coalesce(residues, '')),
                                                                        E'[^a-z0-9 \\n]', '', 'g'), E'\\\\s+') AS w FROM doc) x
                              WHERE length(w) >= 3 GROUP BY w ORDER BY w`)).rows;
    assert.deepEqual([...words], slow.map((r) => [r.w, r.n]));
});
