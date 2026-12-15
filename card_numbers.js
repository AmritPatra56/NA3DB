// The five pair numbers on each search card (24.3), stored per entry in card_numbers (migration 034).
// Working them out reads the whole entry: a cold page of 100 ribosomes took 28.7 s on live.
import { query } from "./db.js";
import { entry_contents, entry_residues, entry_base_pairs, entry_assemblies } from "./search.js";
import { arc_views, arc_summary } from "./detail.js";

export const CARD_KEYS = ["strands", "nucleotides", "pairs", "modified", "wc"];

// The slow way, as the entry's arcs do it: the asymmetric unit's numbers.
export async function card_numbers_of(id, q = query) {
    let [contents, residues, pairs, assemblies] = await Promise.all([
        entry_contents(id, q), entry_residues(id, q), entry_base_pairs(id, q), entry_assemblies(id, q)]);
    return arc_summary(arc_views(contents.entities, residues, pairs, assemblies, "").au);
}

// Entries with a stored row; a row of nulls is an entry with nothing to draw.
export async function stored_card_numbers(ids, q = query) {
    let r = await q(`SELECT entry_id, ${CARD_KEYS.join(", ")} FROM card_numbers WHERE entry_id = ANY($1)`, [ids]);
    return new Map(r.rows.map((row) => [row.entry_id,
        row.strands === null ? null : Object.fromEntries(CARD_KEYS.map((k) => [k, row[k]]))]));
}

export function card_numbers_sql(id, v) {
    let values = CARD_KEYS.map((k) => (v ? String(Number(v[k])) : "NULL"));
    return `INSERT INTO card_numbers (entry_id, ${CARD_KEYS.join(", ")}) ` +
           `VALUES ('${id.replace(/'/g, "''")}', ${values.join(", ")}) ` +
           `ON CONFLICT (entry_id) DO UPDATE SET ${CARD_KEYS.map((k) => `${k} = EXCLUDED.${k}`).join(", ")};`;
}
