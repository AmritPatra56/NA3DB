import { test, after } from "node:test";
import assert from "node:assert/strict";
import { query, transaction, close } from "../db.js";
import { apply_one } from "./migrate.mjs";

after(close);

// The app's 15 s limit stopped 026 (index builds, 40 s on a laptop) half way.
test("a migration runs without the app's time limit, and only it", async () => {
    let seen;
    await assert.rejects(transaction(async (q) => {
        await apply_one(q, "test_only.sql", "CREATE TEMP TABLE seen AS SELECT current_setting('statement_timeout') AS v");
        seen = (await q("SELECT v FROM seen")).rows[0].v;
        throw new Error("roll back");
    }), /roll back/);
    assert.equal(seen, "0");
    assert.equal((await query("SHOW statement_timeout")).rows[0].statement_timeout, "15s");
});
