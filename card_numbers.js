// The five pair numbers on each search card (24.3), stored per entry in card_numbers (migration 034).
// Working them out reads the whole entry: a cold page of 100 ribosomes took 28.7 s on live.
import { query } from "./db.js";
import { entity_kind, entry_base_pairs, entry_assemblies } from "./search.js";
import { pair_arcs, identity_op, arc_summary } from "./detail.js";

export const CARD_KEYS = ["strands", "nucleotides", "pairs", "modified", "wc"];

// Only what the numbers need: each nucleic-acid molecule's chains, length and modified positions. The whole
// entry, proteins and sources too, was read before, and every assembly drawn: 2.5 times slower over 1,489 entries (26.6).
async function nucleic_acids(id, q) {
    let result = await q(
        `WITH e AS MATERIALIZED (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1)),
         r AS MATERIALIZED (
             SELECT s.entity_id, max(s.num) AS last,
                    array_agg(DISTINCT s.num) FILTER (WHERE c.mon_nstd_flag = 'n') AS modified
               FROM entity_poly_seq s LEFT JOIN chem_comp c ON c.id = s.mon_id
              WHERE s.entry_id = (SELECT id FROM e) GROUP BY s.entity_id),
         a AS MATERIALIZED (
             SELECT entity_id, array_agg(id::text) AS labels
               FROM struct_asym WHERE entry_id = (SELECT id FROM e) GROUP BY entity_id)
         SELECT p.entity_id AS id, p.type,
                regexp_replace(p.pdbx_seq_one_letter_code_can, '\\s', '', 'g') AS sequence,
                COALESCE(a.labels, '{}') AS labels, r.last, COALESCE(r.modified, '{}') AS modified
           FROM entity_poly p
           LEFT JOIN a ON a.entity_id = p.entity_id
           LEFT JOIN r ON r.entity_id = p.entity_id
          WHERE p.entry_id = (SELECT id FROM e) AND p.type ILIKE '%nucleotide%'`, [String(id).trim()]);
    return {
        entities: result.rows.map((m) => ({ id: m.id, kind: entity_kind("polymer", m.type), sequence: m.sequence,
                                            length: m.sequence?.length, chains: m.labels.map((label) => ({ label })) })),
        residues: new Map(result.rows.map((m) => [m.id, [
            ...(m.last === null ? [] : [{ pos: m.last }]),
            ...m.modified.map((pos) => ({ pos, modified: true }))]]))
    };
}

// The slow way, as the entry's arcs do it: the asymmetric unit's numbers.
export async function card_numbers_of(id, q = query) {
    let [{ entities, residues }, pairs, { opers }] = await Promise.all([
        nucleic_acids(id, q), entry_base_pairs(id, q), entry_assemblies(id, q)]);
    return arc_summary(pair_arcs(entities, residues, pairs, { identity: identity_op(opers), flat: true }));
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
