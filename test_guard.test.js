// test_guard.test.js - the guard that keeps tests off a real database. No database.

import test from "node:test";
import assert from "node:assert";
import { spawnSync } from "node:child_process";
import { is_test_run, require_test_database } from "./test_guard.js";

// Loads db.js in a process of its own. The pool only connects on a query, so nothing is contacted.
function load_db(env, flags = []) {
    let { NODE_TEST_CONTEXT, DB_NAME, ...rest } = process.env;
    return spawnSync(process.execPath, [...flags, "--input-type=module", "-e", 'await import("./db.js")'],
        { cwd: import.meta.dirname, env: { ...rest, ...env }, encoding: "utf8" });
}

test("a name ending in _test passes", () => {
    assert.doesNotThrow(() => require_test_database("na3db_test"));
});

test("any other name is refused, and the message says what to do", () => {
    for (let name of [undefined, "", "na3db", "test", "na3db_test_old", "na3db_TEST"]) {
        assert.throws(() => require_test_database(name), /ends in _test[^]*\.env\.example to \.env\.test/, String(name));
    }
});

test("this file counts as a test run", () => {
    assert.ok(is_test_run());
});

test("db.js refuses a real or missing name inside a test run", () => {
    for (let env of [{ DB_NAME: "na3db" }, {}]) {
        let run = load_db({ ...env, NODE_TEST_CONTEXT: "child-v8" });
        assert.notStrictEqual(run.status, 0);
        assert.match(run.stderr, /Tests refused/);
    }
    assert.strictEqual(load_db({ DB_NAME: "na3db_test", NODE_TEST_CONTEXT: "child-v8" }).status, 0);
});

test("db.js loads with any name outside a test run, as the website does", () => {
    for (let env of [{ DB_NAME: "na3db" }, {}]) {
        let run = load_db(env);
        assert.strictEqual(run.status, 0, run.stderr);
    }
});

test("npm test stops at the guard, before any test file", () => {
    let { DB_NAME, ...env } = process.env;
    let run = spawnSync(process.execPath, ["test_guard.js"], { cwd: import.meta.dirname, env, encoding: "utf8" });
    assert.strictEqual(run.status, 1);
    assert.match(run.stderr, /^Tests refused: DB_NAME is not set/);
});
