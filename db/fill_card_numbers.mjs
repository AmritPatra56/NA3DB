// Prints SQL that stores each entry's card numbers (migration 034). Read-only itself:
// pipe the output to psql as the database owner.
//
// Run: node db/fill_card_numbers.mjs [--all] | psql ... -1 -q
// Without --all only entries with no row yet; --all after NApair pairs are reloaded.
import { query, close } from "../db.js";
import { card_numbers_of, card_numbers_sql } from "../card_numbers.js";

const AT_ONCE = 4;

let all = process.argv.includes("--all");
let ids = (await query(`SELECT e.id FROM entry e
                         ${all ? "" : "WHERE NOT EXISTS (SELECT 1 FROM card_numbers c WHERE c.entry_id = e.id)"}
                         ORDER BY e.id`)).rows.map((r) => r.id);
console.error(`${ids.length} entries`);

for (let i = 0; i < ids.length; i += AT_ONCE) {
    let part = ids.slice(i, i + AT_ONCE);
    let values = await Promise.all(part.map((id) => card_numbers_of(id)));
    part.forEach((id, j) => console.log(card_numbers_sql(id, values[j])));
    if ((i + AT_ONCE) % 1000 < AT_ONCE) console.error(`${Math.min(i + AT_ONCE, ids.length)} done`);
}
await close();
