import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { transaction, close } from "../db.js";

after(close);

const first_check = async () => (await readFile(new URL("./after_load_checks.sql", import.meta.url), "utf8"))
    .replace(/--.*$/gm, "").split(";").find((s) => /no_atoms/.test(s));

// The loader writes the row even when the file has no value ('?' or '.' becomes NULL),
// so a missing row alone never counts an empty title or method (Michaela, Dec 2026).
test("the first check counts an empty title, paper title and method", async () => {
    let sql = await first_check();
    let counts = async (q) => (await q(sql)).rows[0];
    let before, with_empty;
    await assert.rejects(transaction(async (q) => {
        before = await counts(q);
        await q("INSERT INTO entry (id) VALUES ('ZZ98')");
        await q("INSERT INTO struct (entry_id, title) VALUES ('ZZ98', NULL)");
        await q("INSERT INTO citation (id, entry_id, title) VALUES ('primary', 'ZZ98', '  ')");
        await q("INSERT INTO exptl (entry_id, method, ordinal) VALUES ('ZZ98', NULL, 1)");
        with_empty = await counts(q);
        throw new Error("roll back");
    }), /roll back/);
    for (const name of ["no_title", "no_citation_title", "no_method"])
        assert.equal(Number(with_empty[name]) - Number(before[name]), 1, name);
});
