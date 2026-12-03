// Runs the NApair data rules (db/napair_rules.sql) on a database and lists what breaks.
// Run: node --env-file=../interface/.env db/check_napair.mjs   (exit 1 if a rule fails)
import { transaction, close } from "../db.js";
import { run_rules } from "./napair_rules.js";

let results = await run_rules(transaction);
await close();

let failed = 0;
for (const r of results) {
    let mark = r.count === 0 ? "ok  " : r.kind === "note" ? "note" : "FAIL";
    if (mark === "FAIL") failed++;
    console.log(`${mark}  ${r.name.padEnd(34)} ${String(r.count).padStart(7)}  ${(r.ms / 1000).toFixed(1)} s  ${r.says}`);
    for (const e of r.count ? r.examples : []) console.log(`        ${JSON.stringify(e)}`);
}
console.log(failed ? `${failed} rule(s) failed.` : "All rules hold.");
process.exit(failed ? 1 : 0);
