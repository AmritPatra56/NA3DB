// The NApair data rules (db/napair_rules.sql) hold on the database under test.
// That each rule catches a break is tested in db/test_load_napair.py.
import test, { after } from "node:test";
import assert from "node:assert";
import { transaction, close } from "../db.js";
import { read_rules, run_rules } from "./napair_rules.js";

after(close);

test("the rules file reads as named rules and notes, each a query", () => {
    let rules = read_rules();
    assert.ok(rules.length >= 16, `only ${rules.length} rules`);
    for (const r of rules) {
        assert.match(r.name, /^[a-z_]+$/);
        assert.ok(["rule", "note"].includes(r.kind), `${r.name}: kind ${r.kind}`);
        assert.ok(r.says.length > 10, `${r.name}: no description`);
        assert.match(r.sql, /^(SELECT|WITH)\b/, `${r.name}: not a query`);
        assert.ok(!r.sql.includes(";"), `${r.name}: two statements`);
    }
    assert.equal(new Set(rules.map((r) => r.name)).size, rules.length, "a name is used twice");
});

test("no NApair rule is broken in the database", async () => {
    let broken = (await run_rules(transaction)).filter((r) => r.kind === "rule" && r.count > 0);
    assert.deepEqual(broken.map((r) => `${r.name}: ${r.count} ${JSON.stringify(r.examples)}`), []);
});

test("the rules only read", async () => {
    await assert.rejects(run_rules(transaction, [{ name: "w", kind: "rule", says: "", sql: "SELECT nextval(pg_get_serial_sequence('pdbx_poly_seq_scheme', 'id'))" }]),
                         /read-only transaction/);
});
