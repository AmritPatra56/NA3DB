import { query } from "./db.js";
import { sequence_pattern } from "./filters.js";

// Where an NA sequence search matched in each result (13.9), so the card can show it.
const AROUND = 3;
const SHOWN = 2;

// Every place the pattern starts in one chain's letters, overlaps too (GAGA in GAGAGA is two).
export function find_hits(letters, pattern) {
    let re = new RegExp(pattern, "g");
    let hits = [];
    for (let m; (m = re.exec(letters)); re.lastIndex = m.index + 1) {
        hits.push({ at: m.index, length: m[0].length });
    }
    return hits;
}

// { "1B23": { hits: [{ chains, asym, from, to, at, length, before, hit, after }], more } } for the entries on one page.
// from and to are the residue numbers people read; at is the place in the chain's sequence (1 = first), which the
// 1D and 2D views key on.
export async function sequence_matches(pdb_ids, text, q = query) {
    let pattern = sequence_pattern(text ?? "");
    if (!pattern || pdb_ids.length === 0) return {};
    let found = (await q(`SELECT ep.entry_id, ep.entity_id, regexp_replace(ep.pdbx_seq_one_letter_code_can, '\\s', '', 'g') AS letters
                          FROM entity_poly ep
                          WHERE ep.entry_id = ANY($1)
                            AND (ep.type ILIKE '%ribonucleotide%')
                            AND ep.pdbx_seq_one_letter_code_can ~ $2
                          ORDER BY ep.entry_id, ep.entity_id`, [pdb_ids, pattern])).rows;
    if (found.length === 0) return {};

    // Keyed by asym_id, as the 1D and 2D views are; pdb_strand_id is the chain name people read.
    let numbers = (await q(`SELECT entry_id, entity_id, asym_id, pdb_strand_id AS chain, seq_id, auth_seq_num AS num
                            FROM pdbx_poly_seq_scheme
                            WHERE entry_id = ANY($1)
                            ORDER BY entry_id, entity_id, asym_id, seq_id`, [found.map((r) => r.entry_id)])).rows;
    let chains = {};
    for (const n of numbers) {
        let key = `${n.entry_id} ${n.entity_id}`;
        let entity = (chains[key] ??= {});
        (entity[n.asym_id] ??= { name: n.chain, nums: {} }).nums[n.seq_id] = n.num;
    }

    let out = {};
    for (const r of found) {
        let into = (out[r.entry_id] ??= { hits: [], more: 0 });
        let entity = chains[`${r.entry_id} ${r.entity_id}`] ?? {};
        let asyms = Object.keys(entity);
        for (const h of find_hits(r.letters, pattern)) {
            if (into.hits.length >= SHOWN) { into.more += 1; continue; }
            let first = entity[asyms[0]]?.nums ?? {};
            into.hits.push({
                chains: [...new Set(asyms.map((a) => entity[a].name))],
                asym: asyms[0] ?? null,
                from: first[h.at + 1] ?? String(h.at + 1),
                to: first[h.at + h.length] ?? String(h.at + h.length),
                at: h.at + 1,
                length: h.length,
                before: (h.at > AROUND ? "…" : "") + r.letters.slice(Math.max(0, h.at - AROUND), h.at),
                hit: r.letters.slice(h.at, h.at + h.length),
                after: r.letters.slice(h.at + h.length, h.at + h.length + AROUND) + (h.at + h.length + AROUND < r.letters.length ? "…" : "")
            });
        }
    }
    return out;
}
