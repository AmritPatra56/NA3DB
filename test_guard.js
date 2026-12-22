// test_guard.js - tests may only use a database made for tests (26.1).
//
// db.js calls it whenever a test loads it, and `npm test` runs this file
// first, so the whole run stops with one message instead of one per file.

export function is_test_run() {
    return Boolean(process.env.NODE_TEST_CONTEXT)
        || process.execArgv.includes("--test")
        || /\.test\.js$/.test(process.argv[1] ?? "");
}

export function require_test_database(name) {
    if (name?.endsWith("_test")) return;
    throw new Error(
        `Tests refused: DB_NAME is ${name ? `"${name}"` : "not set"}, and tests only run on a database whose name ends in _test.\n`
        + "Copy .env.example to .env.test, set DB_NAME=na3db_test and your DB_PASSWORD there, and run again.\n"
        + "A DB_NAME set in the shell wins over .env.test: if that is the cause, run `unset DB_NAME`.");
}

if (import.meta.main) {
    try {
        require_test_database(process.env.DB_NAME);
    } catch (err) {
        console.error(err.message);
        process.exitCode = 1;
    }
}
