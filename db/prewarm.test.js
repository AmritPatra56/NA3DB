// db/prewarm.sql reads what the pages use into RAM (18.23): every table and index but the atoms.
// The test account may not create pg_prewarm, so this runs the file's list, not the reading.
import test, { after } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { query, close } from "../db.js";

after(() => close());

const sql = readFileSync(new URL("./prewarm.sql", import.meta.url), "utf8");
const list = sql.match(/FOR r IN\s+([\s\S]+?)\s+LOOP/)?.[1];

test("the prewarm list is every table and index but the atoms, indexes first", async () => {
    assert.ok(list, "no FOR r IN ... LOOP in prewarm.sql");
    const got = (await query(list)).rows;
    const { rows: all } = await query(`
        SELECT c.relname, c.relkind = 'i' AS is_index, coalesce(t.relname, c.relname) AS of
          FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          LEFT JOIN pg_index x ON x.indexrelid = c.oid LEFT JOIN pg_class t ON t.oid = x.indrelid
         WHERE n.nspname = 'public' AND c.relkind IN ('r', 'm', 'i')`);
    const names = new Set(got.map((r) => r.relname));
    for (const r of all) assert.equal(names.has(r.relname), r.of !== "atom_site", r.relname);
    assert.ok(names.has("pdbx_poly_seq_scheme") && names.has("chain_numbers_pkey"));
    // Long values (2D drawings) live in each table's TOAST table, read with it.
    const { rows: toast } = await query(`
        SELECT t.relname, i.relname AS index, c.relname AS of
          FROM pg_class c JOIN pg_class t ON t.oid = c.reltoastrelid
          JOIN pg_index x ON x.indrelid = t.oid JOIN pg_class i ON i.oid = x.indexrelid
         WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'm')`);
    assert.ok(toast.some((r) => r.of === "layout_2d"));
    for (const r of toast) {
        assert.equal(names.has(r.relname), r.of !== "atom_site", `${r.of} toast`);
        assert.equal(names.has(r.index), r.of !== "atom_site", `${r.of} toast index`);
    }
    const first_table = got.findIndex((r) => r.relkind !== "i");
    assert.ok(got.slice(first_table).every((r) => r.relkind !== "i"), "an index after a table");
});
