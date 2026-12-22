import { query } from "./db.js";
import { plain_sequence } from "./filters.js";
import { clean_text, singular, count_entries, organism_suggestions, ligand_suggestions, nonstandard_suggestions } from "./search.js";
import { taxa_named, name_key, lineage_of } from "./taxonomy.js";

// Each entry's words made distinct on their own: counting DISTINCT ids sorted every word of the archive on disk (26.6).
const VOCABULARY = `
    SELECT w, count(*)::int AS n
      FROM doc CROSS JOIN LATERAL (
          SELECT DISTINCT w
            FROM regexp_split_to_table(
                     prose || ' ' || regexp_replace(lower(coalesce(entities, '') || ' ' || coalesce(residues, '')),
                                                    E'[^a-z0-9 \\n]', '', 'g'),
                     E'\\\\s+') w
           WHERE length(w) >= 3) x
     GROUP BY w
     ORDER BY w`;

const SIGNATURE = `SELECT count(*)::text || ' ' || coalesce(sum(hashtext(prose))::text, '0') AS s FROM doc`;
const CHECK_MS = 60 * 1000;

let vocab = null;
let checked = 0;
let pending = null;

export async function vocabulary(q = query) {
    if (vocab && Date.now() - checked < CHECK_MS) return vocab;
    pending ??= (async () => {
        try {
            let sig = (await q(SIGNATURE)).rows[0].s;
            if (!vocab || vocab.signature !== sig) {
                let rows = (await q(VOCABULARY)).rows;
                vocab = { signature: sig, words: new Map(rows.map((r) => [r.w, r.n])) };
            }
            checked = Date.now();
            return vocab;
        } finally {
            pending = null;
        }
    })();
    return pending;
}

// Built at start-up, not on the first search that finds nothing (26.6).
export const warm_vocabulary = (q = query) => vocabulary(q).catch(() => {});

// Optimal string alignment: a swap counts as one slip.
export function distance(a, b, cap) {
    if (Math.abs(a.length - b.length) > cap) return cap + 1;
    let prev2 = null;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        let cur = [i], low = i;
        for (let j = 1; j <= b.length; j++) {
            let c = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                c = Math.min(c, prev2[j - 2] + 1);
            }
            cur.push(c);
            low = Math.min(low, c);
        }
        if (low > cap) return cap + 1;
        prev2 = prev;
        prev = cur;
    }
    return prev[b.length];
}

// Short words are not corrected: tna is one slip from rna, dna, tra.
const MIN_LENGTH = 4;
const slips = (word) => (word.length <= 7 ? 1 : 2);

function known(word, words) {
    let one = singular(word);
    for (const w of words.keys()) {
        if (w.includes(word) || w.includes(one)) return true;
    }
    return false;
}

export function closest(word, words, limit = 3) {
    let cap = slips(word), found = [];
    for (const [w, n] of words) {
        let d = distance(word, w, cap);
        if (d <= cap) found.push({ w, n, d });
    }
    let best = Math.min(...found.map((f) => f.d));
    found = found.filter((f) => f.d === best);
    return found
        .filter((f) => !found.some((g) => g !== f && f.w.includes(g.w)))
        .sort((a, b) => b.n - a.n)
        .slice(0, limit);
}

const MAX_UNKNOWN = 3;
const MAX_TRIED = 9;
const MAX_OFFERED = 3;

function as_typed(typed, word) {
    return /^[A-Z]/.test(typed) ? word[0].toUpperCase() + word.slice(1) : word;
}

export async function did_you_mean(query_params, q = query) {
    if (query_params.match === "excludes") return [];
    let offers = [...await search_box_offers(query_params, q), ...await organism_offers(query_params)];
    return offers.slice(0, MAX_OFFERED);
}

const ORGANISM_BOXES = { source_organism: "source_organisms", expression_host: "expression_hosts" };

async function organism_offers(query_params) {
    let offers = [];
    for (const [field, role] of Object.entries(ORGANISM_BOXES)) {
        let typed = clean_text(String(query_params[field] ?? ""));
        let key = name_key(typed);
        if (key.length < MIN_LENGTH || taxa_named(typed).length > 0) continue;

        let cap = slips(key);
        let close_rows = (await organism_suggestions(role))
            .map((row) => ({
                row,
                d: Math.min(...[row.code, ...row.name.split(", ")].filter(Boolean)
                    .map((n) => distance(key, name_key(n), cap)))
            }))
            .filter((c) => c.d <= cap);
        let best = Math.min(...close_rows.map((c) => c.d));
        let picks = close_rows.filter((c) => c.d === best)
            .sort((a, b) => b.row.entries - a.row.entries).slice(0, MAX_OFFERED);

        for (const { row } of picks) {
            let total = await count_entries({ ...query_params, [field]: row.code });
            if (total > 0) offers.push({ field, value: row.code, total });
        }
    }
    return offers;
}

async function search_box_offers(query_params, q) {
    let text = clean_text(String(query_params.q ?? ""));
    if (!text) return [];

    let { words } = await vocabulary(q);

    let tokens = [...text.matchAll(/[\p{L}\p{N}]+/gu)]
        .map((m) => ({ typed: m[0], at: m.index, word: m[0].toLowerCase() }))
        .filter((t) => t.word.length >= MIN_LENGTH && !known(t.word, words));

    if (tokens.length === 0 || tokens.length > MAX_UNKNOWN) return [];

    let options = tokens.map((t) => closest(t.word, words));
    if (options.some((o) => o.length === 0)) return [];

    let combos = [[]];
    for (const o of options) combos = combos.flatMap((c) => o.map((x) => [...c, x]));
    combos = combos
        .map((c) => ({ picks: c, slips: c.reduce((s, x) => s + x.d, 0) }))
        .sort((a, b) => a.slips - b.slips)
        .slice(0, MAX_TRIED);

    let offers = await Promise.all(combos.map(async ({ picks, slips }) => {
        let fixed = text;
        for (let i = tokens.length - 1; i >= 0; i--) {
            let t = tokens[i];
            fixed = fixed.slice(0, t.at) + as_typed(t.typed, picks[i].w) + fixed.slice(t.at + t.typed.length);
        }
        let total = await count_entries({ ...query_params, q: fixed });
        return { q: fixed, total, slips };
    }));

    let seen = new Set();
    return offers
        .filter((o) => o.total > 0 && !seen.has(o.q) && seen.add(o.q))
        .sort((a, b) => a.slips - b.slips || b.total - a.total)
        .slice(0, MAX_OFFERED)
        .map(({ q, total }) => ({ field: "q", value: q, total }));
}

const NAME_LINES = `
    SELECT 'authors' AS kind, trim(x) AS name, array_agg(DISTINCT id) AS ids
      FROM doc, unnest(string_to_array(authors, E'\\n')) x WHERE trim(x) <> '' GROUP BY 2
    UNION ALL
    SELECT 'molecules', trim(x), array_agg(DISTINCT id)
      FROM doc, unnest(string_to_array(entities, E'\\n')) x WHERE trim(x) <> '' GROUP BY 2`;

let names = null;
let names_checked = 0;
let names_pending = null;

// Loaded at start-up so the first keystroke does not wait.
export const warm_box_names = (q = query) => box_names(q).catch(() => {});

async function box_names(q) {
    if (names && Date.now() - names_checked < CHECK_MS) return names;
    names_pending ??= (async () => {
        try {
            let sig = (await q(SIGNATURE)).rows[0].s;
            if (!names || names.signature !== sig) {
                let by = { authors: new Map(), molecules: new Map() };
                for (const r of (await q(NAME_LINES)).rows) {
                    if (r.name.includes("\"") || r.name.length > LONGEST_NAME) continue;
                    let key = r.name.toLowerCase();
                    let seen = by[r.kind].get(key);
                    if (!seen) by[r.kind].set(key, { name: r.name, ids: new Set(r.ids), best: r.ids.length });
                    else {
                        r.ids.forEach((id) => seen.ids.add(id));
                        if (r.ids.length > seen.best) Object.assign(seen, { name: r.name, best: r.ids.length });
                    }
                }
                let ids = (await q(`SELECT id FROM doc ORDER BY id`)).rows.map((r) => r.id);
                let chemical = (r) => ({ code: r.code, name: r.code, also: r.name ?? "", held: r.entries });
                names = {
                    signature: sig, ids,
                    authors:   [...by.authors.values()].map((n) => ({ name: n.name, held: n.ids.size })),
                    residues:  (await nonstandard_suggestions(q)).map(chemical),
                    ligands:   (await ligand_suggestions(q)).map(chemical)
                };
                let chemicals = new Set([...names.residues, ...names.ligands].map((r) => r.also.toLowerCase()));
                names.molecules = [...by.molecules.values()]
                    .filter((n) => !chemicals.has(n.name.toLowerCase()) && !n.name.includes("*"))
                    .map((n) => ({ name: n.name, held: n.ids.size }));
            }
            names_checked = Date.now();
            return names;
        } finally {
            names_pending = null;
        }
    })();
    return names_pending;
}

const LONGEST_NAME = 60;
export const BOX_MIN_LENGTH = 2;
const PER_GROUP = 3;
const TRIED = 6;
const IDS_SHOWN = 4;

// Words split on non-alphanumerics, so "west" finds Patterson-West.
export function word_start(name, text) {
    let lower = name.toLowerCase();
    if (lower.startsWith(text)) return 0;
    let at = lower.indexOf(text);
    while (at > 0) {
        if (!/[a-z0-9]/.test(lower[at - 1])) return 1;
        at = lower.indexOf(text, at + 1);
    }
    return null;
}

function as_person(text) {
    let words = text.split(/\s+/).filter(Boolean);
    if (words.length < 2 || words.length > 3 || !words.every((w) => /^[a-z][a-z'-]*\.?$/.test(w))) return null;
    let family = words.at(-1);
    if (family.endsWith(".") || family.length < 2) return null;
    return { family, initials: words.slice(0, -1).map((w) => w[0]).join("") };
}

function is_person(name, person) {
    let [family, given = ""] = name.toLowerCase().split(/,\s*/);
    return family === person.family && given.replace(/[^a-z]/g, "").startsWith(person.initials);
}

function best(rows, rank, limit) {
    let seen = new Set();
    return rows.map((r) => [rank(r), r])
        .filter(([k]) => k !== null)
        .sort(([ka, a], [kb, b]) => ka - kb || b.held - a.held || a.name.localeCompare(b.name))
        .map(([, r]) => r)
        .filter((r) => {
            let key = r.name.toLowerCase().replace(/[^a-z0-9]/g, "");
            return !seen.has(key) && seen.add(key);
        })
        .slice(0, limit);
}

function near(name, text) {
    let cap = slips(text), found = null;
    for (const word of name.toLowerCase().split(/[^a-z0-9]+/)) {
        if (word.length < MIN_LENGTH) continue;
        let d = Math.min(distance(text, word, cap), distance(text, word.slice(0, text.length), cap));
        if (d <= cap && (found === null || d < found)) found = d;
    }
    return found;
}

function chemical_rank(r, lower) {
    let code = r.code.toLowerCase();
    if (code === lower) return -1;
    if (code.startsWith(lower)) return 0;
    return word_start(r.also ?? "", lower) === null ? null : 1;
}

// A picked molecule is the molecule-name filter, so the home page box can say "Molecule" (25.8).
const FILTER_OF = { organisms: "source_organism", residues: "nonstandard_residue", ligands: "ligand",
                    molecules: "entity_name" };
// An NtC class as DNATCO names them, two letters and two digits, or NANT (25.8).
export const NTC_CLASS = /^([A-Z]{2}[0-9]{2}|NANT)$/i;

const species_shaped = (name) => /^[A-Z][a-z]+ [a-z]+$/.test(name);
let organisms_made = { from: null, rows: [] };
export function organism_rows(list) {
    if (organisms_made.from === list) return organisms_made.rows;
    let lineages = list.map((o) => lineage_of(o.code));
    let rows = list.map((o) => {
        let key = name_key(o.code);
        let common = o.name ?? "";
        let row = { code: o.code, name: o.code, common, also: common, held: o.entries };
        if (!species_shaped(o.code) || !lineages.some((l) => l.includes(key))) return row;
        return { ...row, label: `All ${o.code}`, also: [common.split(", ")[0], "every strain"].filter(Boolean).join(", ") };
    });
    organisms_made = { from: list, rows };
    return rows;
}
const ORDER = ["authors", "organisms", "residues", "ligands", "molecules"];

export async function box_suggestions(query_params, q = query) {
    let text = clean_text(String(query_params.q ?? ""));
    if (text.length < BOX_MIN_LENGTH || text.includes("\"")) return { text, groups: [] };
    let lower = text.toLowerCase();

    let held = await box_names(q);
    if (text.length < 3) {
        let code = (r) => (r.code.toLowerCase() === lower ? 0 : null);
        let rows = { residues: held.residues, ligands: held.ligands };
        return { text, groups: await counted_groups(query_params, rows, { residues: code, ligands: code }) };
    }
    let person = as_person(lower);

    let organisms = organism_rows(await organism_suggestions("source_organisms"));
    // Matched by the last word: mouse finds "house mouse", not "mouse-ear cress".
    let organism_rank = (o) => {
        let common = (o.common ?? "").toLowerCase().split(/,\s*/).filter(Boolean);
        if (o.name.toLowerCase() === lower || common.includes(lower)) return -1;
        let own = word_start(o.name, lower);
        if (own !== null) return own;
        return common.some((c) => c.startsWith(lower) && !/[ -]/.test(c.slice(lower.length).trimEnd())
                                  || c.split(" ").at(-1).startsWith(lower)) ? 1 : null;
    };

    let ranks = {
        authors:   (r) => word_start(r.name, lower) ?? (person && is_person(r.name, person) ? 0 : null),
        organisms: organism_rank,
        residues:  (r) => chemical_rank(r, lower),
        ligands:   (r) => chemical_rank(r, lower),
        molecules: (r) => word_start(r.name, lower)
    };
    let rows = { authors: held.authors, organisms, residues: held.residues, ligands: held.ligands, molecules: held.molecules };

    let groups = await counted_groups(query_params, rows, ranks);

    // Letters that read as a nucleic-acid sequence (13.9) are offered as one, first, so a sequence is never
    // answered with close spellings. Only A, C, G, U and T, as the box searches: "tRNA" and "human" are all
    // IUPAC codes but are words (19.5).
    if (plain_sequence(text)) {
        let total = await count_entries({ ...query_params, q: "", na_sequence: text });
        if (total > 0) groups.unshift({ kind: "sequence", items: [{ filter: "na_sequence", value: text, label: text.toUpperCase(), also: "U and T match each other", total }] });
    }

    // Typed in full, an NtC class is offered as one, first: as words it finds nothing (25.8).
    if (NTC_CLASS.test(text)) {
        let code = text.toUpperCase();
        let total = await count_entries({ ...query_params, q: "", assigned_ntc: code });
        if (total > 0) groups.unshift({ kind: "ntc", items: [{ filter: "assigned_ntc", value: code, label: code, also: "NtC class", total }] });
    }

    let near_miss = false;
    if (groups.length === 0 && /^[a-z0-9]+$/.test(lower) && lower.length >= MIN_LENGTH) {
        let close = (name, also) => {
            let d = [near(name, lower), also ? near(also, lower) : null].filter((x) => x !== null);
            return d.length ? Math.min(...d) : null;
        };
        groups = await counted_groups(query_params, rows, Object.fromEntries(ORDER.map((kind) =>
            [kind, (r) => close(r.code ?? r.name, r.common ?? r.also)])));
        near_miss = groups.length > 0;
    }

    if (/^[0-9][a-z0-9]{2,3}$/i.test(text)) {
        let upper = text.toUpperCase();
        let ids = held.ids.filter((id) => id.startsWith(upper)).slice(0, IDS_SHOWN);
        if (ids.length) groups.unshift({ kind: "entries", items: ids.map((id) => ({ value: id, label: id, href: `/structure/${id}` })) });
    }
    return { text, groups, ...(near_miss ? { near: true } : {}) };
}

async function counted_groups(query_params, rows, ranks) {
    let groups = await Promise.all(ORDER.filter((kind) => rows[kind]).map(async (kind) => {
        let tried = best(rows[kind], ranks[kind], TRIED);
        let filter = FILTER_OF[kind];
        let asks = tried.map((r) => (filter
            ? { ...query_params, q: "", [filter]: r.code ?? r.name }
            : { ...query_params, q: `"${r.name}"` }));
        let totals = await Promise.all(asks.map((a) => count_entries(a)));
        let items = tried.map((r, i) => ({
            ...(filter ? { filter, value: r.code ?? r.name, label: r.label ?? r.code ?? r.name } : { value: `"${r.name}"`, label: r.name }),
            ...(r.also ? { also: r.also } : {}),
            total: totals[i]
        })).filter((item) => item.total > 0).slice(0, PER_GROUP);
        return { kind, items };
    }));
    return groups.filter((g) => g.items.length);
}
