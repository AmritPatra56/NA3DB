import { readFileSync } from "node:fs";
import { query } from "./db.js";
import { dot_bracket_record } from "./detail.js";
import { clean_title, pdb_author } from "./cite.js";
import { sequence_key, compare_chains, best_rank } from "./sameseq.js";
import { sequence_matches } from "./seq_match.js";
import { ID_MAX, id_list, id_parts, IS_ION, WATER } from "./filters.js";
import { taxa_named, taxa_exactly_named, taxon, is_common_name, lineage_of, name_key } from "./taxonomy.js";
import { FILTERS, COLUMNS, TEXT_FILTERS, PILL_FILTERS, SOURCES_SQL, sort_by,
         page_size_from, match_mode, RESOLUTION_SQL, BROWSE, browse_row,
         REPORT_TABLES, report_fields, MOLECULE_COLUMNS, LIGAND_COLUMNS,
         modified_sql, plain_sequence, sequence_pattern } from "./filters.js";

// PostgreSQL refuses NUL in text.
const SEQUENCE_FILTER = FILTERS.find((f) => f.key === "na_sequence");

function as_text(value) {
    if (value === undefined) return "";
    if (Array.isArray(value)) return as_text(value[0]);
    return String(value).replaceAll("\u0000", "");
}

const SPELLED = {
    "ß": "ss", "æ": "ae", "œ": "oe", "ø": "o", "ł": "l", "đ": "d", "ð": "d", "þ": "th", "ı": "i",
    "α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "ε": "epsilon", "ζ": "zeta",
    "η": "eta", "θ": "theta", "ι": "iota", "κ": "kappa", "λ": "lambda", "μ": "mu", "ν": "nu",
    "ξ": "xi", "ο": "omicron", "π": "pi", "ρ": "rho", "σ": "sigma", "ς": "sigma", "τ": "tau",
    "υ": "upsilon", "φ": "phi", "χ": "chi", "ψ": "psi", "ω": "omega"
};
const SPELLED_RE = new RegExp(`[${Object.keys(SPELLED).join("")}]`, "giu");

// The data is plain ASCII, so accents are folded. Curly quotes become straight.
export function clean_text(value) {
    return value
        .replace(/[\u201C\u201D\u201E\u201F\u00AB\u00BB\u2033\u301D\u301E\uFF02]/g, "\"")
        .normalize("NFD").replace(/\p{M}/gu, "")
        .replace(SPELLED_RE, (ch) => {
            let lower = ch.toLowerCase(), spelled = SPELLED[lower];
            return ch === lower ? spelled : spelled[0].toUpperCase() + spelled.slice(1);
        })
        .replace(/\s+/g, " ")
        .replace(/[\x00-\x1f\x7f]/g, "")
        .trim();
}

function as_list(value) {
    if (value === undefined) return [];

    let parts = Array.isArray(value) ? value : String(value).split(",");

    return parts.map(function (part) {
        return String(part).replaceAll("\u0000", "").trim();
    }).filter(function (part) {
        return part !== "" && part !== "any";
    });
}

function query_to_filters(query) {
    let filters = {};

    TEXT_FILTERS.forEach(function (key) {
        filters[key] = clean_text(as_text(query[key]));
    });

    PILL_FILTERS.forEach(function (key) {
        filters[key] = as_list(query[key]);
    });

    return filters;
}

function like_contains(text) {
    // The doc view separates fields with newlines.
    return "%" + String(text).replace(/[\r\n]+/g, " ").replace(/[\\%_]/g, "\\$&") + "%";
}

// Spaces kept: "nt RNA" would become "ntrna" and match tRNA.
function like_normalised(text) {
    let stripped = String(text)
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, "")
        .replace(/\s+/g, " ")
        .trim();

    if (stripped === "") return "%-%";

    return "%" + stripped + "%";
}

// Letters only: 1DNS is an id, not a plural.
export function singular(word) {
    if (word.length < 4 || !/^[a-z]+$/i.test(word)) return word;
    if (/ies$/i.test(word)) return word.slice(0, -3) + "y";
    if (/(ch|sh|x|ss|z)es$/i.test(word)) return word.slice(0, -2);
    if (/[^su]s$/i.test(word)) return word.slice(0, -1);
    return word;
}

const MAX_UNITS = 12;

export function search_units(text) {
    let units = [];
    if ((text.match(/"/g) ?? []).length % 2 === 1) text += "\"";
    let rest = text.replace(/"([^"]*)"/g, (_, phrase) => {
        phrase = phrase.trim();
        if (phrase) units.push(Object.defineProperty([phrase], "exact", { value: true }));
        return " ";
    });
    let words = rest.replaceAll("\"", " ")
        .replace(/(^| )([b-hj-z])\.(?=[a-z]{2})/gi, "$1$2. ")   // e.coli -> e. coli
        .split(" ").filter(Boolean);

    for (let i = 0; i < words.length; i++) {
        let word = words[i], next = words[i + 1];
        // "E. coli" glues like "E coli".
        if (/^[b-hj-z]\.?$/i.test(word) && next) {
            let letter = word[0];
            units.push([`${letter} ${next}`, `${letter}${next}`, `${letter}-${next}`, `${next} ${letter}`]);
            i++;
            continue;
        }
        let one = singular(word);
        units.push(word.toLowerCase().startsWith(one.toLowerCase()) ? [one] : [word, one]);
    }

    return units.length > MAX_UNITS ? [[text]] : units;
}

export const is_exact = (unit) => unit.exact === true;

// Escaped for meaning; the value is a parameter.
const regex_literal = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

// A newline does not separate words, so a phrase cannot span two fields.
export function exact_pattern(phrase) {
    let words = phrase.split(/[\s-]+/).filter(Boolean);
    if (words.length === 0) return null;
    return "(^|[^[:alnum:]])" + words.map(regex_literal).join("[[:blank:]-]+") + "([^[:alnum:]]|$)";
}

const NAME_WORD = /^[a-z][a-z'-]*\.?$/i;

export function author_form(text) {
    let words = text.replaceAll("\"", " ").split(/\s+/).filter(Boolean);
    if (words.length < 2 || words.length > 3 || !words.every((w) => NAME_WORD.test(w))) return null;

    let family = words.at(-1);
    if (family.endsWith(".") || family.length < 2) return null;

    let given = words.slice(0, -1).map((w) => w.replace(/\.$/, ""));
    let [first, ...middle] = given;
    let initial = first[0];

    let pattern = "(^|\n)" + regex_literal(family) + ",[[:blank:]]*"
        + (first.length > 1 ? `(${regex_literal(initial)}\\.|${regex_literal(first)}\\M)`
                            : `${regex_literal(initial)}(\\.|\\M)`)
        + middle.map((m) => `[[:blank:]-]*${regex_literal(m[0])}(\\.|\\M)`).join("");

    let shown = `${family}, ${[initial, ...middle.map((m) => m[0])].map((c) => c.toUpperCase() + ".").join("")}`;
    return { pattern, family, shown };
}

const KINDS = {
    text:  { active: (v) => v !== "",     param: (v) => like_contains(v),
             normalised: (v) => like_normalised(v) },
    range: { active: (v) => v !== "",     param: (v) => Number(v) },
    // Anything else matches nothing rather than reaching PostgreSQL as NaN.
    number: { active: (v) => v !== "",    param: (v) => (/^\s*\d{1,9}\s*$/.test(v) ? Number(v) : -1) },
    pills: { active: (v) => v.length > 0, param: (v) => v }
};

const text_param_of = (filter, rule, value) =>
    filter.common_name_is_taxon && is_common_name(value) ? null : rule.param(value);

export const NOT = "not_";

export function build_where(query_params) {
    let f = query_to_filters(query_params);

    let tests = [];
    let values = [];

    // ?~ and ?@ first, or the bare ? would take their question marks.
    function bind(clause, value, normalised, typed) {
        values.push(value);

        let sql = clause.replaceAll("?~", "\u0000").replaceAll("?@", "\u0001")
                        .replaceAll("?", "$" + values.length);

        if (sql.includes("\u0000")) {
            values.push(normalised);
            sql = sql.replaceAll("\u0000", "$" + values.length);
        }
        if (sql.includes("\u0001")) {
            values.push(taxa_named(typed));
            sql = sql.replaceAll("\u0001", "$" + values.length + "::int[]");
        }

        return sql;
    }
    const add = (clause, value, normalised, typed) => tests.push(bind(clause, value, normalised, typed));
    const param = (value) => { values.push(value); return "$" + values.length; };

    const author_clause = (name) =>
        `EXISTS (SELECT 1 FROM doc d WHERE d.id = e.id
                    AND d.prose LIKE ${param(like_normalised(name.family))}
                    AND d.authors ~* ${param(name.pattern)})`;

    const exact_clause = (phrase) => {
        let pattern = exact_pattern(phrase);
        if (!pattern) return "FALSE";

        let narrow = phrase.split(/[\s-]+/).filter(Boolean).map((word) => {
            let loose = param(like_contains(word));
            return `(d.prose LIKE ${param(like_normalised(word))} OR d.id ILIKE ${loose}
                     OR d.entities ILIKE ${loose} OR d.residues ILIKE ${loose})`;
        }).join(" AND ");

        let re = param(pattern);
        let found = [`EXISTS (SELECT 1 FROM doc d WHERE d.id = e.id AND ${narrow}
                    AND (d.id ~* ${re} OR d.title ~* ${re} OR d.entities ~* ${re}
                         OR d.authors ~* ${re} OR d.organisms ~* ${re} OR d.residues ~* ${re}))`];

        let taxa = taxa_exactly_named(phrase);
        if (taxa.length) {
            found.push(`e.id IN (SELECT s.entry_id FROM ${SOURCES_SQL} s WHERE s.taxid = ANY(${param(taxa)}::int[]))`);
        }

        let name = author_form(phrase);
        if (name) found.push(author_clause(name));

        return `(${found.join("\n      OR ")})`;
    };

    // COALESCE: an entry the clause cannot judge counts as not matching.
    let excluded = query_to_filters(Object.fromEntries(Object.entries(query_params)
        .filter(([k]) => k.startsWith(NOT)).map(([k, v]) => [k.slice(NOT.length), v])));
    let asked = [...FILTERS.map((filter) => ({ filter, value: f[filter.key], not: false })),
                 ...FILTERS.map((filter) => ({ filter, value: excluded[filter.key], not: true }))];

    let turning = null;
    const turn = () => {
        if (turning === null) return;
        let own = tests.splice(turning).map((sql) => sql.replace(/^\s*AND\s+/, ""));
        if (own.length) tests.push(`AND NOT COALESCE((${own.join("\n    AND ")}), FALSE)`);
        turning = null;
    };

    for (const { filter, value: asked_value, not } of asked) {
        turn();
        if (not) turning = tests.length;
        let value = asked_value;

        // A pasted list of IDs, in the box or in Entry ID: exactly those entries (13.10).
        if ((filter.words || filter.id_list) && id_list(value)) {
            add("AND e.id = ANY(?)", id_list(value));
            continue;
        }

        if (filter.words) {
            let clauses = search_units(value).map((unit) => {
                if (is_exact(unit)) return exact_clause(unit[0]);
                let either = unit.map((spelling) =>
                    bind(filter.where, like_contains(spelling), like_normalised(spelling), spelling)
                        .replace(/^\s*AND\s+/, ""));
                return `(${either.join("\n         OR ")})`;
            });
            if (clauses.length === 0) continue;

            // Excluded words: each one leaves out its entries on its own.
            if (not) {
                tests.push(`AND (${clauses.join("\n     OR ")})`);
                continue;
            }
            let name = value.includes("\"") ? null : author_form(value);
            let all = clauses.join("\n     AND ");
            let also = [name ? author_clause(name) : null,
                        plain_sequence(value) ? bind(SEQUENCE_FILTER.where, sequence_pattern(value)).replace(/^\s*AND\s+/, "") : null]
                .filter(Boolean);
            tests.push(also.length ? `AND ((${all})\n     OR ${also.join("\n     OR ")})` : `AND ${all}`);
            continue;
        }

        if (filter.clause) {
            let sql = filter.clause(value, not ? excluded : f);
            if (sql) tests.push(sql);
            continue;
        }

        let rule = KINDS[filter.kind];
        if (!rule.active(value)) continue;

        if (filter.pattern) {
            let pattern = filter.pattern(value);
            if (pattern === null) tests.push("AND FALSE");
            else add(filter.where, pattern);
            continue;
        }

        if (filter.expand) value = filter.expand(value);

        if (filter.max_length && value.trim().length > filter.max_length) {
            tests.push("AND FALSE");
            continue;
        }

        if (filter.each_word) {
            let words = value.split(/[\s,]+/).filter(Boolean);
            add(filter.where, (words.length ? words : [value]).map(like_contains));
            continue;
        }

        let is_part = filter.code_list ? (p) => /^[A-Za-z0-9]{1,5}$/.test(p)
                    : filter.taxon_list ? (p) => taxa_named(p).length > 0
                    : null;
        if (is_part) {
            let parts = value.split(",").map((p) => p.trim());
            if (parts.length > 1 && parts.every(is_part)) {
                let either = parts.map((p) => bind(filter.where, text_param_of(filter, rule, p),
                                                   rule.normalised && rule.normalised(p), p)
                                              .replace(/^\s*AND\s+/, ""));
                tests.push(`AND (${either.join("\n         OR ")})`);
                continue;
            }
        }

        add(filter.where, text_param_of(filter, rule, value), rule.normalised && rule.normalised(value), value);
    }
    turn();

    if (tests.length === 0) return { where: "TRUE", values };

    let search = tests
        .map((sql) => sql.replace(/^\s*AND\s+/, ""))
        .join("\n    AND ");

    // Inverts the whole search, so contains and excludes add up to the whole table.
    if (match_mode(as_text(query_params.match)) === "excludes") {
        return { where: "NOT (\n    " + search + "\n)", values };
    }

    return { where: search, values };
}

// e.id breaks ties, so a row cannot land on two pages.
const order_of = (sort) => (sort.unique ? sort.sql : `${sort.sql}, e.id`);

// Search, count and both exports read an address here, so they cannot drift apart (26.5).
function entry_search(query_params) {
    let sort = sort_by(as_text(query_params.sort));
    return { ...build_where(query_params), join: sort.join, order: order_of(sort) };
}

async function count_matching({ where, values }, q = query) {
    let counted = await q(`SELECT count(*) AS n FROM entry e WHERE ${where}`, values);
    return Number(counted.rows[0].n);
}

const EXPORT_LIMIT = 5000;

// Far past any real last page, but small enough to write into OFFSET (19.9).
const PAGE_MAX = 100000;

function as_page(value) {
    let n = Math.floor(Number(as_text(value)));

    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(n, PAGE_MAX);
}

export async function search_entries(query_params) {
    let search = entry_search(query_params);
    let { where, values, join, order } = search;
    let page = as_page(query_params.page);

    // Written straight into LIMIT, so only one of three numbers.
    let page_size = page_size_from(query_params.per_page);

    // Ids first: with the columns in the same query the last page took 1.7 s.
    const rows_of = (p) => query(`SELECT ${ENTRY_COLUMNS} ${ENTRY_JOINS}
               WHERE e.id IN (
                   SELECT e.id FROM entry e
                   ${join}
                   WHERE ${where}
                   ORDER BY ${order}
                   LIMIT ${page_size} OFFSET ${(p - 1) * page_size}
               )
               ORDER BY ${order}`, values);

    let [rows, total] = await Promise.all([rows_of(page), count_matching(search)]);

    // A page typed past the end shows the last page (19.9).
    let last = Math.max(1, Math.ceil(total / page_size));
    if (page > last) {
        page = last;
        rows = await rows_of(page);
    }
    let seq = as_text(query_params.na_sequence) || (plain_sequence(as_text(query_params.q)) ? as_text(query_params.q) : "");
    let matches = await sequence_matches(rows.rows.map((r) => r.pdb_id), seq);

    let ids = id_list(as_text(query_params.entry_id)) ?? id_list(as_text(query_params.q));
    return {
        ...(ids ? { not_found: await ids_not_found(ids) } : {}),
        results:   rows.rows.map((r) => (matches[r.pdb_id] ? { ...r, seq_match: matches[r.pdb_id] } : r)),
        total:     total,
        page:      page,
        pages:     Math.ceil(total / page_size),
        page_size: page_size,
        ...await how_read(query_params)
    };
}

// The IDs of a pasted list that NA3DB does not hold, in the order they were pasted.
export async function ids_not_found(ids, q = query) {
    let held = new Set((await q("SELECT id FROM entry WHERE id = ANY($1)", [ids])).rows.map((r) => r.id));
    return ids.filter((id) => !held.has(id));
}

async function how_read(query_params) {
    let text = clean_text(as_text(query_params.q));
    let units = text ? search_units(text) : [];
    return {
        exact:     units.some(is_exact),
        phrase:    !text.includes("\"") && units.length >= 2 ? `"${text}"` : null,
        stored_as: await stored_names(text)
    };
}

async function stored_names(text) {
    if (!text) return [];

    let names = text.includes("\"")
        ? search_units(text).filter(is_exact).map((unit) => author_form(unit[0]))
        : [author_form(text)];
    names = names.filter(Boolean);
    if (names.length === 0) return [];

    let found = await query(`SELECT n.shown FROM unnest($1::text[], $2::text[], $3::text[]) AS n(shown, family, pattern)
                              WHERE EXISTS (SELECT 1 FROM doc d WHERE d.prose LIKE n.family AND d.authors ~* n.pattern)`,
                            [names.map((n) => n.shown), names.map((n) => like_normalised(n.family)), names.map((n) => n.pattern)]);
    return found.rows.map((r) => r.shown);
}

export async function database_stats() {
    let result = await query(`SELECT (SELECT count(*) FROM entry) AS total,
                                     (SELECT max(loaded_at) FROM loaded_entries) AS updated`);
    let row = result.rows[0];
    return { total: Number(row.total), updated: row.updated };
}

export async function count_entries(query_params) {
    return count_matching(entry_search(query_params));
}

const BROWSE_TTL_MS = 10 * 60 * 1000;
export const BROWSE_TOP = 10;
// Each top list and the filter its chips set: ions and ligands both search by ligand code.
const TOP_SOURCES = {
    ion: { key: "ligand", list: () => ligand_suggestions(query, "ion") },
    ligand: { key: "ligand", list: () => ligand_suggestions(query, "ligand") },
    nonstandard_residue: { key: "nonstandard_residue", list: () => nonstandard_suggestions() }
};
let browse_cache = null;
// One rebuild at a time (19.20): later visitors share it, or get the old numbers while it runs.
let browse_build = null;
let browse_rebuilds = 0;
let browse_counted = 0;
export const browse_work = () => ({ rebuilds: browse_rebuilds, counted: browse_counted, building: browse_build });

// A row whose list already says how many entries it has is not counted again (19.20).
const counted = (rows) => Promise.all(rows.map(async (row) => {
    if (row.count !== undefined) return row;
    browse_counted++;
    return { ...row, count: await count_entries(row.params) };
}));
function with_share(rows) {
    let most = Math.max(...rows.map((r) => r.count), 1);
    return rows.map((r) => ({ ...r, share: r.count / most }));
}

export function kingdom_organisms(organisms, within, n = BROWSE_TOP) {
    let chosen = [];
    for (const o of organisms) {
        let lineage = lineage_of(o.code);
        if (!lineage.includes(name_key(within))) continue;
        if (lineage.some((l) => l.startsWith("unclassified ") || l === "environmental samples")) continue;
        if (chosen.some((c) => lineage.includes(name_key(c.code)))) continue;
        chosen.push(o);
        if (chosen.length === n) break;
    }
    return chosen;
}

async function options_of(row) {
    if (row.within) {
        let chosen = kingdom_organisms(await organism_suggestions("source_organisms"), row.within,
                                       row.more ? Infinity : BROWSE_TOP);
        return chosen.map((o) => ({ ...browse_row(o.code, "source_organism", [o.code], o.name.split(", ")[0] || null), count: o.entries }));
    }
    if (row.top) {
        // A row with more (16.3) sends them all; the page shows BROWSE_TOP at a time.
        let source = TOP_SOURCES[row.top];
        let codes = await source.list();
        if (!row.more) codes = codes.slice(0, BROWSE_TOP);
        return codes.map((c) => ({ ...browse_row(c.code, source.key, [c.code], c.name), count: c.entries }));
    }
    return row.choices ?? [];
}

// A list that grows with the archive: only kinds with entries, the most first (stable, so ties keep their order).
export const by_count = (row, options) =>
    row.by_count ? options.filter((o) => o.count > 0).sort((a, b) => b.count - a.count) : options;

// A row that only lists what the archive holds (Other methods) is left out while it holds nothing.
export const shown_rows = (rows) => rows.filter((r) => !(r.hide_empty && r.count === 0));

async function build_browse() {
    browse_rebuilds++;
    return Promise.all(BROWSE.map(async (group) => ({
        ...group,
        rows: with_share(shown_rows(await Promise.all(group.rows.map(async (row) => {
            browse_counted++;
            return {
                ...row,
                count: await count_entries(row.params),
                options: with_share(by_count(row, await counted(await options_of(row))))
            };
        }))))
    })));
}

// now: tests pass a later time to see the numbers grow old.
export async function browse_counts(now = Date.now()) {
    if (browse_cache && now - browse_cache.at < BROWSE_TTL_MS) return browse_cache.groups;

    if (!browse_build) {
        browse_build = build_browse()
            .then((groups) => { browse_cache = { at: now, groups }; return groups; })
            .finally(() => { browse_build = null; });
        // A failed rebuild keeps the old numbers; the next visitor tries again.
        browse_build.catch(() => {});
    }
    return browse_cache ? browse_cache.groups : browse_build;
}

// limit: tests pass a small one to see the cut (19.6).
export async function export_entries(query_params, q = query, limit = EXPORT_LIMIT) {
    let search = entry_search(query_params);
    let { where, values, order } = search;

    // One after the other: q may be one connection.
    let rows = await q(`SELECT ${STRUCTURE_COLUMNS} ${ENTRY_JOINS}
                         WHERE ${where}
                         ORDER BY ${order}
                         LIMIT ${limit}`, values);
    let total = await count_matching(search, q);

    return {
        results:   rows.rows,
        total:     total,
        truncated: total > rows.rows.length,
        limit
    };
}

// One more than the limit is read, so a cut list is known without counting them all.
async function export_ids(query_params, q, limit) {
    let { where, values, order } = entry_search(query_params);

    let ids = (await q(`SELECT e.id ${ENTRY_JOINS}
                         WHERE ${where}
                         ORDER BY ${order}
                         LIMIT ${limit + 1}`, values)).rows.map((r) => r.id);
    return { ids: ids.slice(0, limit), cut: ids.length > limit };
}

export async function export_molecules(query_params, q = query, limit = EXPORT_LIMIT) {
    let { ids, cut } = await export_ids(query_params, q, limit);

    let proteins = as_text(query_params.proteins) === "1";
    let rows = await q(
        `SELECT ${MOLECULE_COLUMNS.map((c) => `${c.select} AS ${c.key}`).join(",\n    ")}
           FROM entity_poly ep
           JOIN entity en ON en.entry_id = ep.entry_id AND en.id = ep.entity_id
           LEFT JOIN (${modified_sql(!proteins)}) mods ON mods.entry_id = ep.entry_id AND mods.entity_id = ep.entity_id
          WHERE ep.entry_id = ANY($1)
            ${proteins ? "" : "AND ep.type ILIKE '%nucleotide%'"}
          ORDER BY array_position($1, ep.entry_id),
                   ep.type NOT ILIKE '%nucleotide%',
                   length(ep.entity_id), ep.entity_id`,
        [ids]);

    return { results: rows.rows, total: rows.rows.length, entries: ids.length, proteins, truncated: cut, limit };
}

export async function export_ligands(query_params, q = query, limit = EXPORT_LIMIT) {
    let { ids, cut } = await export_ids(query_params, q, limit);
    let water = as_text(query_params.water) === "1";

    let rows = await q(
        `SELECT ${LIGAND_COLUMNS.map((c) => `${c.select} AS ${c.key}`).join(",\n    ")}
           FROM pdbx_entity_nonpoly n
           JOIN entity en ON en.entry_id = n.entry_id AND en.id = n.entity_id
           JOIN chem_comp cc ON cc.id = n.comp_id
          WHERE n.entry_id = ANY($1)
            ${water ? "" : `AND n.comp_id NOT IN ${WATER}`}
          ORDER BY array_position($1, n.entry_id), length(n.entity_id), n.entity_id`,
        [ids]);

    return { results: rows.rows, total: rows.rows.length, entries: ids.length, water, truncated: cut, limit };
}

export async function export_dot_brackets(query_params, q = query) {
    let { ids } = await export_ids(query_params, q, EXPORT_LIMIT);

    // From the nucleic acid molecules to their chains: starting from every chain, tRNA's
    // 2,206 structures (with ribosomes) checked 789,264 chains, 37 s; this way 1 s (18.24).
    let chains = (await q(
        `WITH na AS MATERIALIZED (
             SELECT entry_id, entity_id, pdbx_seq_one_letter_code_can
               FROM entity_poly
              WHERE entry_id = ANY($1) AND type ILIKE '%nucleotide%')
         SELECT a.entry_id, a.id AS asym,
                (SELECT s.pdb_strand_id FROM pdbx_poly_seq_scheme s
                  WHERE s.asym_id = a.id AND s.entry_id = a.entry_id LIMIT 1) AS auth,
                regexp_replace(na.pdbx_seq_one_letter_code_can, '\\s', '', 'g') AS sequence
           FROM na
           JOIN struct_asym a ON a.entry_id = na.entry_id AND a.entity_id = na.entity_id
          ORDER BY array_position($1, a.entry_id), length(na.entity_id), na.entity_id,
                   length(a.id), a.id`, [ids])).rows;

    // Joined in JS: the planner looped over 370,000 pairs and took 16 s.
    // NApair: the pair's first annotation decides, as on the structure page.
    let cww = new Set((await q(
          `SELECT k FROM (SELECT DISTINCT ON (entry_id, base_pair_id) entry_id || ' ' || base_pair_id AS k, lw_family_name
                            FROM ndb_base_pair_annotation WHERE entry_id = ANY($1)
                           ORDER BY entry_id, base_pair_id, id) a
            WHERE lw_family_name = 'cWW'`, [ids])).rows.map((r) => r.k));

    let listed = (await q(
          `SELECT concat_ws(' ', entry_id, id, pdb_model_num, label_asym_id_1, label_seq_id_1, label_comp_id_1,
                            label_asym_id_2, label_seq_id_2, label_comp_id_2) AS r
             FROM ndb_base_pair_list
            WHERE entry_id = ANY($1) AND struct_oper_id_1 = '1' AND struct_oper_id_2 = '1'
              -- A free nucleotide has no position, so no place in a chain's dot-bracket (18.22);
              -- concat_ws would also drop its empty number and shift the columns after it.
              AND label_seq_id_1 IS NOT NULL AND label_seq_id_2 IS NOT NULL`,
        [ids])).rows.flatMap(({ r }) => {
            let [entry_id, base_pair_id, model, asym_1, pos_1, comp_id_1, asym_2, pos_2, comp_id_2] = r.split(" ");
            return cww.has(`${entry_id} ${base_pair_id}`)
                ? [{ entry_id, model: +model, asym_1, pos_1: +pos_1, comp_id_1, asym_2, pos_2: +pos_2, comp_id_2 }]
                : [];
        });

    // By the parent base, so PSU pairs as U.
    let parent = new Map((await q(`SELECT id, parent_comp_id FROM chem_comp WHERE parent_comp_id IS NOT NULL`)).rows
        .map((r) => [r.id, r.parent_comp_id]));
    let base = (comp) => (parent.get(comp) ?? comp).replace(/^D(?=[ACGTU]$)/, "").replace("T", "U");

    let first = new Map();
    for (const p of listed) first.set(p.entry_id, Math.min(first.get(p.entry_id) ?? Infinity, p.model));
    // NApair keeps a record of a run that found nothing (an overall row with 0 pairs, like 470D),
    // so such an entry gets a dot-bracket of only dots.
    let annotated = new Set((await q(
          `SELECT entry_id FROM ndb_base_pair_overall WHERE entry_id = ANY($1)`, [ids])).rows
        .map((r) => r.entry_id));

    let pairs = listed.filter((p) => p.model === first.get(p.entry_id) &&
                                     ["AU", "CG", "GU"].includes([base(p.comp_id_1), base(p.comp_id_2)].sort().join("")));

    let by_entry = (rows) => Map.groupBy(rows, (r) => r.entry_id);
    let chains_of = by_entry(chains);
    let pairs_of = by_entry(pairs);
    let records = [];
    let unannotated = [];

    for (const id of ids) {
        if (!chains_of.has(id)) continue;
        if (!annotated.has(id)) { unannotated.push(id); continue; }
        records.push(dot_bracket_record(id, chains_of.get(id), pairs_of.get(id) ?? []));
    }

    return { text: records.join(""), records: records.length, unannotated };
}

function columns_sql(scope) {
    return COLUMNS
        .filter((c) => c.scope === scope)
        .map((c) => `${c.select} AS ${c.key}`)
        .join(",\n    ");
}

const ENTRY_COLUMNS = columns_sql("entry");

const STRUCTURE_COLUMNS = report_fields(REPORT_TABLES.find((t) => t.key === "structures"))
    .map(({ key }) => {
        let c = COLUMNS.find((col) => col.key === key);
        let back = c.fallback && COLUMNS.find((col) => col.key === c.fallback);
        let select = c.report_select ?? c.select;
        return `${back ? `COALESCE(${select}, ${back.select})` : select} AS ${key}`;
    })
    .join(",\n    ");

const DETAIL_COLUMNS = columns_sql("detail");

// LEFT JOIN: 52 entries have no organism row.
export const ENTRY_JOINS = `
    FROM entry e
    LEFT JOIN struct s                ON s.entry_id   = e.id
    -- One row per entry however many methods it has (1OLN has two, migration 019).
    LEFT JOIN LATERAL (SELECT string_agg(x.method, ', ' ORDER BY x.ordinal) AS method
                         FROM exptl x WHERE x.entry_id = e.id) ex ON TRUE
    LEFT JOIN pdbx_database_status ds ON ds.entry_id  = e.id

    LEFT JOIN ndb_struct_ntc_overall ntc ON ntc.entry_id = e.id
    LEFT JOIN ndb_base_pair_overall bpo  ON bpo.entry_id = e.id
`;

export async function find_entry(id) {
    let result = await query(
        `SELECT ${ENTRY_COLUMNS}, ${DETAIL_COLUMNS} ${ENTRY_JOINS}
         WHERE UPPER(e.id) = UPPER($1)
         LIMIT 1`,
        [as_text(id).trim()]
    );

    return result.rows[0];
}

// Only the id and title, for the parts of a structure page. The full row
// counts the atoms (0.4 s for a big ribosome), and a page loads four parts.
export async function entry_ref(id) {
    let result = await query(
        `SELECT e.id AS pdb_id, s.title AS title
         FROM entry e
         LEFT JOIN struct s ON s.entry_id = e.id
         WHERE UPPER(e.id) = UPPER($1)
         LIMIT 1`,
        [as_text(id).trim()]
    );

    return result.rows[0];
}

const POLY_KINDS = {
    "polyribonucleotide":                                "RNA",
    "polydeoxyribonucleotide":                           "DNA",
    "polydeoxyribonucleotide/polyribonucleotide hybrid": "DNA/RNA hybrid",
    "polypeptide(L)":                                    "Protein",
    "polypeptide(D)":                                    "Protein",
    "polysaccharide(D)":                                 "Oligosaccharide",
    "polysaccharide(L)":                                 "Oligosaccharide"
};
const ENTITY_KINDS = { "water": "Water", "branched": "Oligosaccharide" };

// Nucleic acids first: in 786 entries entity 1 is a protein.
const KIND_ORDER = ["RNA", "DNA", "DNA/RNA hybrid", "Protein",
                    "Oligosaccharide", "Ion", "Ligand", "Water", "Other"];

// bound: what the filters would call a non-polymer (has_ion, has_ligand, has_water).
export function entity_kind(entity_type, poly_type, bound) {
    if (poly_type) return POLY_KINDS[poly_type] || "Other";
    if (entity_type === "non-polymer") return bound;
    return ENTITY_KINDS[entity_type] || "Other";
}

// Entity ids are text, so "10" would sort before "2".
function by_kind_then_id(a, b) {
    return KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)
        || a.id.length - b.id.length
        || a.id.localeCompare(b.id);
}

// Ligands and water have no author chain id: the schema has no non-polymer scheme.
const blank = (v) => (v && v.trim()) || null;

export function source_of(rows) {
    if (!rows.length) return null;
    let segments = rows.map((r) => ({ organism: blank(r.organism), taxid: r.taxid ?? null,
                                      from: r.beg ?? null, to: r.fin ?? null,
                                      common_name: blank(r.common), strain: blank(r.strain),
                                      gene: blank(r.gene), cell_line: blank(r.cell_line),
                                      details: blank(r.details) }));
    let host = rows.find((r) => blank(r.host) || r.host_taxid);
    let hosted = host && !segments.every((s) => s.taxid && s.taxid === host.host_taxid)
               ? { organism: blank(host.host), taxid: host.host_taxid ?? null } : null;
    return { kind: rows[0].kind, segments: segments.length > 1 ? segments
                                         : [{ ...segments[0], from: null, to: null }],
             host: hosted };
}

export async function entry_contents(id, q = query) {
    let result = await q(
        `-- Each table is read once, by entry. Looked up per molecule, the indexes led by entity_id put
         -- every molecule on its own page: over 1,100 page reads for the 64 molecules of 5J8B (26.6).
         WITH e AS MATERIALIZED (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1)),
         ep AS MATERIALIZED (
             SELECT entity_id, type, pdbx_seq_one_letter_code_can AS seq
               FROM entity_poly WHERE entry_id = (SELECT id FROM e)),
         np AS MATERIALIZED (
             SELECT entity_id, comp_id FROM pdbx_entity_nonpoly WHERE entry_id = (SELECT id FROM e)),
         ch AS MATERIALIZED (
             SELECT a.entity_id, json_agg(json_build_object('label', a.id)
                                          ORDER BY length(a.id), a.id) AS chains
               FROM struct_asym a WHERE a.entry_id = (SELECT id FROM e) GROUP BY a.entity_id),
         rf AS MATERIALIZED (
             SELECT r.entity_id, json_agg(DISTINCT jsonb_build_object(
                        'db', r.db_name, 'code', r.db_code,
                        'accession', r.pdbx_db_accession)) AS refs
               FROM struct_ref r WHERE r.entry_id = (SELECT id FROM e) GROUP BY r.entity_id),
         -- The three ways a molecule is made; one entity uses only one.
         made AS MATERIALIZED (
             SELECT g.entity_id, 'Expressed' AS kind, g.pdbx_src_id AS src,
                    g.pdbx_gene_src_scientific_name AS organism,
                    g.pdbx_gene_src_ncbi_taxonomy_id AS taxid,
                    g.pdbx_host_org_scientific_name AS host,
                    g.pdbx_host_org_ncbi_taxonomy_id AS host_taxid,
                    g.pdbx_beg_seq_num AS beg, g.pdbx_end_seq_num AS fin,
                    g.gene_src_common_name AS common, g.gene_src_strain AS strain,
                    g.pdbx_gene_src_gene AS gene, NULL AS cell_line, NULL AS details
               FROM entity_src_gen g WHERE g.entry_id = (SELECT id FROM e)
             UNION ALL
             SELECT n.entity_id, 'Natural', n.pdbx_src_id, n.pdbx_organism_scientific,
                    n.pdbx_ncbi_taxonomy_id, NULL, NULL,
                    n.pdbx_beg_seq_num, n.pdbx_end_seq_num,
                    n.common_name, n.strain, NULL, n.pdbx_cell_line, n.details
               FROM entity_src_nat n WHERE n.entry_id = (SELECT id FROM e)
             UNION ALL
             SELECT y.entity_id, 'Synthetic', y.pdbx_src_id, y.organism_scientific,
                    y.ncbi_taxonomy_id, NULL, NULL,
                    y.pdbx_beg_seq_num, y.pdbx_end_seq_num,
                    y.organism_common_name, NULL, NULL, NULL, y.details
               FROM pdbx_entity_src_syn y WHERE y.entry_id = (SELECT id FROM e)),
         sr AS MATERIALIZED (
             SELECT entity_id, json_agg(made ORDER BY src, kind) AS sources FROM made GROUP BY entity_id)
         SELECT en.id, en.type, en.pdbx_description AS description,
                en.pdbx_number_of_molecules AS copies, en.formula_weight,
                ep.type AS poly_type,
                regexp_replace(ep.seq, '\\s', '', 'g') AS sequence,
                np.comp_id,
                CASE WHEN np.comp_id IN ${WATER} THEN 'Water' WHEN ${IS_ION} THEN 'Ion' ELSE 'Ligand' END AS bound,
                COALESCE(ch.chains, '[]') AS chains,
                COALESCE(rf.refs, '[]') AS refs,
                COALESCE(sr.sources, '[]') AS sources
           FROM entity en
           LEFT JOIN ep ON ep.entity_id = en.id
           LEFT JOIN np ON np.entity_id = en.id
           LEFT JOIN chem_comp cc ON cc.id = np.comp_id
           LEFT JOIN ch ON ch.entity_id = en.id
           LEFT JOIN rf ON rf.entity_id = en.id
           LEFT JOIN sr ON sr.entity_id = en.id
          WHERE en.entry_id = (SELECT id FROM e)`,
        [as_text(id).trim()]
    );

    let [stats, modified] = await Promise.all([chain_stats(id, q), modified_nucleotides(id, q)]);

    let entities = result.rows.map((row) => ({
        id:             row.id,
        kind:           entity_kind(row.type, row.poly_type, row.bound),
        type:           row.type,
        poly_type:      row.poly_type,
        description:    row.description,
        copies:         row.copies,
        formula_weight: row.formula_weight,
        comp_id:        row.comp_id,
        sequence:       row.sequence || null,
        length:         row.sequence ? row.sequence.length : null,
        chains:         row.chains.map((c) => ({ auth: null, ...c, ...stats.get(c.label) })),
        source:         source_of(row.sources),
        references:     sequence_links(row.refs, row.type, row.poly_type, id)
    }));

    return { entities: entities.sort(by_kind_then_id), modified };
}

export async function entry_residues(id, q = query) {
    let result = await q(
        `WITH e AS (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1)),
         s AS (
             SELECT s.entity_id, s.seq_id, s.asym_id,
                    min(s.pdb_seq_num::text || COALESCE(NULLIF(s.pdb_ins_code, ''), '')) AS num,
                    bool_or(s.auth_mon_id IS NOT NULL AND s.auth_mon_id NOT IN ('?', '')) AS seen
               FROM pdbx_poly_seq_scheme s WHERE s.entry_id = (SELECT id FROM e)
              GROUP BY s.entity_id, s.seq_id, s.asym_id),
         p AS (
             SELECT entity_id, seq_id, bool_or(seen) AS seen,
                    (array_agg(num ORDER BY length(asym_id), asym_id))[1] AS num
               FROM s GROUP BY entity_id, seq_id)
         SELECT q.entity_id, q.num AS pos, min(q.mon_id) AS code, p.num AS auth,
                COALESCE(p.seen, true) AS seen,
                bool_or(c.mon_nstd_flag = 'n' AND ep.type ILIKE '%nucleotide%') AS modified,
                min(c.name) AS name
           FROM entity_poly_seq q
           JOIN entity_poly ep ON ep.entry_id = q.entry_id AND ep.entity_id = q.entity_id
           LEFT JOIN chem_comp c ON c.id = q.mon_id
           LEFT JOIN p ON p.entity_id = q.entity_id AND p.seq_id = q.num
          WHERE q.entry_id = (SELECT id FROM e)
          GROUP BY q.entity_id, q.num, p.num, p.seen
          ORDER BY q.entity_id, q.num`,
        [as_text(id).trim()]
    );
    let residues = new Map();
    for (const r of result.rows) {
        if (!residues.has(r.entity_id)) residues.set(r.entity_id, []);
        residues.get(r.entity_id).push(r);
    }
    return residues;
}

// Base pairs come from NApair (12.9); FR3D was dropped in 12.19.
// One row per pair, in short column names, for the entries `entries` picks (SQL after "entry_id"),
// and if `chains` is given (a FROM item w(entry, label)) only pairs whose first base is in one of them.
// A pair with two annotations keeps its first (lowest id), as Kuba asked (Dec 3).
function pairs_from(entries, chains = null) {
    let only = chains ? `JOIN ${chains} ON l.entry_id = w.entry AND l.label_asym_id_1 = w.label` : "";
    return `(SELECT DISTINCT ON (l.entry_id, l.id)
                    l.entry_id, l.id AS base_pair_id, l.pdb_model_num AS pdb_model_number,
                    l.label_asym_id_1 AS asym_id_1, l.label_seq_id_1 AS seq_id_1, l.label_comp_id_1 AS comp_id_1,
                    l.pdb_ins_code_1, l.struct_oper_id_1, l.auth_asym_id_1, l.auth_seq_id_1,
                    l.label_asym_id_2 AS asym_id_2, l.label_seq_id_2 AS seq_id_2, l.label_comp_id_2 AS comp_id_2,
                    l.pdb_ins_code_2, l.struct_oper_id_2, l.auth_asym_id_2, l.auth_seq_id_2,
                    a.lw_family_name AS lw_family, a.id AS annotation_id,
                    -- NApair can annotate one pair twice (1B23 C16–C59), so its ratings can outnumber the pairs.
                    count(*) OVER (PARTITION BY l.entry_id, l.id)::int AS annotations
               FROM ndb_base_pair_list l ${only}
               JOIN ndb_base_pair_annotation a ON (a.entry_id, a.base_pair_id) = (l.entry_id, l.id)
              WHERE l.entry_id ${entries}
              ORDER BY l.entry_id, l.id, a.id)`;
}

// The models of an entry that NApair read: scored ones and any with pairs (16.4). [] for one model.
export async function entry_pair_models(id, q = query) {
    let result = await q(
        `WITH e AS (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1))
         SELECT m::int AS model FROM (
             SELECT o.pdb_model_num AS m FROM ndb_base_pair_overall_model o JOIN e ON o.entry_id = e.id
             UNION
             SELECT DISTINCT coalesce(l.pdb_model_num, 1) FROM ndb_base_pair_list l JOIN e ON l.entry_id = e.id) u
          WHERE m IS NOT NULL ORDER BY 1`, [as_text(id).trim()]);
    let models = result.rows.map((r) => r.model);
    return models.length > 1 ? models : [];
}

// model: one of the entry's models; null takes the first with pairs, as everywhere else.
export async function entry_base_pairs(id, q = query, model = null) {
    let result = await q(
        `WITH p AS (
             -- A window, not a subquery per row: the planner re-ran that
             -- subquery for every pair, 13 s for a big NMR ensemble (6WLO).
             SELECT l.*,
                    min(coalesce(l.pdb_model_number, 1)) OVER () AS first_model
               FROM ${pairs_from("= (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1))")} l),
         b AS (
             -- NApair's class and score for the pair's first annotation (12.12).
             SELECT p.*, an.class, an.sub_class, v.napasco_metric AS napasco, v.napasco_annotation AS rating,
                    v.napair_rmsd AS rmsd, v.nearest_curated_bp AS nearest,
                    -- Every rating of a pair NApair annotated twice, so each count can find it (13.1).
                    CASE WHEN p.annotations > 1 THEN
                        (SELECT array_agg(v2.napasco_annotation ORDER BY a2.id)
                           FROM ndb_base_pair_annotation a2
                           LEFT JOIN ndb_base_pair_validation v2 ON (v2.entry_id, v2.id) = (a2.entry_id, a2.id)
                          WHERE (a2.entry_id, a2.base_pair_id) = (p.entry_id, p.base_pair_id)) END AS ratings,
                    translate(regexp_replace(COALESCE(c1.parent_comp_id, p.comp_id_1), '^D(?=[ACGTU]$)', ''), 'T', 'U') AS base_1,
                    translate(regexp_replace(COALESCE(c2.parent_comp_id, p.comp_id_2), '^D(?=[ACGTU]$)', ''), 'T', 'U') AS base_2,
                    regexp_replace(COALESCE(c1.parent_comp_id, p.comp_id_1), '^D(?=[ACGTU]$)', '') AS letter_1,
                    regexp_replace(COALESCE(c2.parent_comp_id, p.comp_id_2), '^D(?=[ACGTU]$)', '') AS letter_2
               FROM p
               LEFT JOIN chem_comp c1 ON c1.id = p.comp_id_1
               LEFT JOIN chem_comp c2 ON c2.id = p.comp_id_2
               LEFT JOIN ndb_base_pair_annotation an ON (an.entry_id, an.id) = (p.entry_id, p.annotation_id)
               LEFT JOIN ndb_base_pair_validation v ON (v.entry_id, v.id) = (p.entry_id, p.annotation_id)
              WHERE coalesce(p.pdb_model_number, 1) = coalesce($2::int, p.first_model))
         SELECT auth_asym_id_1 AS chain_1, auth_asym_id_2 AS chain_2, lw_family AS family,
                coalesce($2::int, first_model) AS model,
                -- Where the pair sits in the sequence, for the arc picture.
                -- Kept out of the CSV and JSON by PAIR_FIELDS.
                asym_id_1 AS label_1, seq_id_1 AS pos_1,
                asym_id_2 AS label_2, seq_id_2 AS pos_2,
                -- Which copy of the chain: 1 is the one in the file; another
                -- number is a symmetry copy from the crystal, so A1 with A8
                -- under 1 and 2 is two strands, not a hairpin in one.
                COALESCE(struct_oper_id_1, '1') AS copy_1,
                COALESCE(struct_oper_id_2, '1') AS copy_2,
                comp_id_1 || auth_seq_id_1 || COALESCE(NULLIF(pdb_ins_code_1, '?'), '') AS res_1,
                comp_id_2 || auth_seq_id_2 || COALESCE(NULLIF(pdb_ins_code_2, '?'), '') AS res_2,
                CASE WHEN lw_family <> 'cWW' THEN 'nc'
                     WHEN least(base_1, base_2) || greatest(base_1, base_2) IN ('CG', 'AU') THEN 'wc'
                     WHEN least(base_1, base_2) || greatest(base_1, base_2) = 'GU' THEN 'gu'
                     ELSE 'nc' END AS kind,
                -- The two bases in order, T kept apart from U ('AT', 'AU',
                -- 'CG', 'GU'), so the section can say A–T for DNA.
                least(letter_1, letter_2) || greatest(letter_1, letter_2) AS bases,
                class, sub_class, napasco, rating, ratings, rmsd, nearest, annotations
           FROM b
          ORDER BY length(auth_asym_id_1), auth_asym_id_1, seq_id_1, seq_id_2`,
        [as_text(id).trim(), Number.isInteger(model) ? model : null]
    );
    return result.rows;
}

// R2DT's 2D layout of each chain that has one, keyed by label asym_id.
export async function entry_layouts_2d(id, q = query) {
    let result = await q(
        `SELECT asym_id, layout, r2dt, width, height, points
           FROM layout_2d
          WHERE entry_id = (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1))
          ORDER BY length(asym_id), asym_id`,
        [as_text(id).trim()]
    );
    return Object.fromEntries(result.rows.map(({ asym_id, ...chain }) => [asym_id, chain]));
}

export async function entry_assemblies(id, q = query) {
    let key = [as_text(id).trim()];
    let [assemblies, opers] = await Promise.all([
        q(`SELECT a.id, a.details, a.oligomeric_count AS count,
                  json_agg(json_build_object('expr', g.oper_expression, 'chains', g.asym_id_list)
                           ORDER BY g.ordinal) AS gens
             FROM pdbx_struct_assembly a
             JOIN pdbx_struct_assembly_gen g ON g.entry_id = a.entry_id AND g.assembly_id = a.id
            WHERE a.entry_id = (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1))
            GROUP BY a.id, a.details, a.oligomeric_count
            ORDER BY length(a.id), a.id`, key),
        q(`SELECT id, ARRAY[matrix_1_1, matrix_1_2, matrix_1_3, vector_1,
                            matrix_2_1, matrix_2_2, matrix_2_3, vector_2,
                            matrix_3_1, matrix_3_2, matrix_3_3, vector_3] AS m
             FROM pdbx_struct_oper_list
            WHERE entry_id = (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1))`, key)]);
    return {
        assemblies: assemblies.rows.map((a) => ({ ...a, gens: a.gens.map((g) => ({
            expr: g.expr, chains: g.chains.split(",") })) })),
        opers: new Map(opers.rows.map((o) => [o.id, o.m.map(Number)]))
    };
}

export async function entry_sequence_tracks(id, q = query) {
    let e = `(SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1))`;
    let [residues, steps] = await Promise.all([
        q(`SELECT s.asym_id AS label, s.seq_id AS pos, min(s.mon_id) AS code,
                  min(s.pdb_seq_num::text || COALESCE(NULLIF(s.pdb_ins_code, ''), '')) AS num,
                  bool_or(s.auth_mon_id IS NOT NULL AND s.auth_mon_id NOT IN ('?', '')) AS seen,
                  min(COALESCE(c.parent_comp_id, s.mon_id)) AS parent,
                  bool_or(c.mon_nstd_flag = 'n') AS modified
             FROM pdbx_poly_seq_scheme s
             JOIN entity_poly ep ON ep.entry_id = s.entry_id AND ep.entity_id = s.entity_id
             LEFT JOIN chem_comp c ON c.id = s.mon_id
            WHERE s.entry_id = ${e} AND ep.type ILIKE '%nucleotide%'
            GROUP BY s.asym_id, s.seq_id
            ORDER BY length(s.asym_id), s.asym_id, s.seq_id`, [as_text(id).trim()]),
        q(`SELECT t.label_asym_id_1 AS label_1, t.label_seq_id_1 AS pos_1,
                  t.label_asym_id_2 AS label_2, t.label_seq_id_2 AS pos_2,
                  m.assigned_ntc AS ntc, m.assigned_cana AS cana,
                  m.confal_score AS confal, m.closest_ntc AS closest
             FROM ndb_struct_ntc_step t
             JOIN ndb_struct_ntc_step_summary m ON m.entry_id = t.entry_id AND m.step_id = t.id
            WHERE t.entry_id = ${e}
              AND coalesce(t.pdb_model_number, 1) = (SELECT min(coalesce(pdb_model_number, 1))
                                                       FROM ndb_struct_ntc_step WHERE entry_id = ${e})
            -- Alternate positions: the map shows alt A, as Mol* and PyMOL do; the NtC table has them all.
            ORDER BY coalesce(t.label_alt_id_1, ''), coalesce(t.label_alt_id_2, ''), t.id`,
          [as_text(id).trim()])
    ]);
    return { residues: residues.rows, steps: steps.rows };
}

async function modified_nucleotides(id, q) {
    let result = await q(
        `WITH m AS (
             SELECT s.asym_id, s.seq_id, s.mon_id,
                    min(s.pdb_strand_id) AS auth,
                    min(s.pdb_seq_num::text || COALESCE(NULLIF(s.pdb_ins_code, ''), '')) AS num,
                    bool_or(s.auth_mon_id IS NOT NULL AND s.auth_mon_id NOT IN ('?', '')) AS seen
               FROM pdbx_poly_seq_scheme s
               JOIN entity_poly p ON p.entry_id = s.entry_id AND p.entity_id = s.entity_id
                                 AND p.type ILIKE '%nucleotide%'
               JOIN chem_comp c   ON c.id = s.mon_id AND c.mon_nstd_flag = 'n'
              WHERE s.entry_id = (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1))
              GROUP BY s.asym_id, s.seq_id, s.mon_id)
         SELECT m.mon_id AS code, c.name, m.asym_id AS label, min(m.auth) AS auth,
                json_agg(json_build_object('num', m.num, 'seen', m.seen) ORDER BY m.seq_id) AS positions
           FROM m JOIN chem_comp c ON c.id = m.mon_id
          GROUP BY m.mon_id, c.name, m.asym_id
          ORDER BY length(m.asym_id), m.asym_id, min(m.seq_id)`,
        [as_text(id).trim()]
    );
    return result.rows;
}

// A PDB self-reference says nothing, so it is left out.
const NCBI = "https://www.ncbi.nlm.nih.gov";
const REFERENCE_URL = {
    UNP:  (r) => ({ label: "UniProt",  url: `https://www.uniprot.org/uniprotkb/${r.accession}`,
                    code: r.accession }),
    GB:   (r, protein) => ({ label: "GenBank", url: `${NCBI}/${protein ? "protein" : "nuccore"}/${r.code}` }),
    TPG:  (r) => ({ label: "GenBank TPA", url: `${NCBI}/nuccore/${r.code}` }),
    REF:  (r, protein) => ({ label: "RefSeq", url: `${NCBI}/${protein ? "protein" : "nuccore"}/${r.code}` }),
    EMBL: (r) => ({ label: "ENA",      url: `https://www.ebi.ac.uk/ena/browser/view/${r.accession}`,
                    code: r.accession }),
    PDB:  (r) => ({ label: "PDB",      url: `https://www.rcsb.org/structure/${r.code}` })
};

function sequence_links(refs, type, poly_type, entry_id) {
    if (type !== "polymer") return [];
    let protein = /^polypeptide/i.test(poly_type || "");

    return refs
        .filter((r) => !(r.db === "PDB" && r.code?.toUpperCase() === as_text(entry_id).trim().toUpperCase()))
        .map((r) => {
            let known = REFERENCE_URL[r.db]?.(r, protein);
            return { db: r.db, code: known?.code ?? r.code, label: known?.label ?? r.db,
                     url: known?.url ?? null };
        })
        .sort((a, b) => a.label.localeCompare(b.label) || a.code.localeCompare(b.code));
}

async function chain_stats(id, q) {
    let result = await q(
        `WITH r AS (
             SELECT s.asym_id, s.seq_id,
                    min(s.pdb_strand_id) AS auth,
                    min(s.pdb_seq_num::text || COALESCE(NULLIF(s.pdb_ins_code, ''), '')) AS num,
                    min(s.mon_id) AS mon,
                    bool_or(s.auth_mon_id IS NOT NULL AND s.auth_mon_id NOT IN ('?', '')) AS seen
               FROM pdbx_poly_seq_scheme s
              WHERE s.entry_id = (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1))
              GROUP BY s.asym_id, s.seq_id)
         SELECT asym_id,
                min(auth) AS auth,
                count(*)::int AS total,
                (count(*) FILTER (WHERE seen))::int AS modelled,
                (array_agg(num ORDER BY seq_id))[1] AS first,
                (array_agg(num ORDER BY seq_id DESC))[1] AS last,
                COALESCE(json_agg(json_build_object('seq', seq_id, 'num', num, 'mon', mon)
                                  ORDER BY seq_id) FILTER (WHERE NOT seen), '[]') AS missing
           FROM r GROUP BY asym_id`,
        [as_text(id).trim()]
    );

    return new Map(result.rows.map((r) => [r.asym_id, {
        auth: r.auth, total: r.total, modelled: r.modelled, first: r.first, last: r.last,
        missing: missing_runs(r.missing)
    }]));
}

export function missing_runs(missing) {
    let runs = [];

    for (const m of missing) {
        let run = runs.at(-1);
        if (run && m.seq === run.to_seq + 1) {
            Object.assign(run, { to: m.num, to_mon: m.mon, to_seq: m.seq, count: run.count + 1 });
        } else {
            runs.push({ from: m.num, from_mon: m.mon, to: m.num, to_mon: m.mon,
                        from_seq: m.seq, to_seq: m.seq, count: 1 });
        }
    }

    return runs.map(({ from_seq, to_seq, ...run }) => ({ ...run, seq: from_seq }));
}

// Only the model the sequence map draws (entry_residues' steps): an NMR ensemble is one molecule
// in many shapes, and 1ANR's 20 models counted 560 steps for its 28 (20.7). Each row says which model of how many.
export async function entry_ntc_classes(id, q = query) {
    let result = await q(
        `WITH st AS (SELECT t.id, coalesce(t.pdb_model_number, 1) AS model
                       FROM ndb_struct_ntc_step t
                      WHERE t.entry_id = (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1))),
              shown AS (SELECT min(model) AS model, count(DISTINCT model)::int AS models FROM st)
         SELECT s.assigned_ntc AS ntc, s.assigned_cana AS cana, count(*)::int AS n,
                shown.model, shown.models
           FROM ndb_struct_ntc_step_summary s
           JOIN st ON st.id = s.step_id
           JOIN shown ON shown.model = st.model
          WHERE s.entry_id = (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1))
          GROUP BY 1, 2, 4, 5`,
        [as_text(id).trim()]
    );
    return result.rows;
}

// Every step of the model the counts above are for, in DNATCO's order: the NtC table (24.59).
export async function entry_ntc_steps(id, q = query) {
    let result = await q(
        `WITH e AS (SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1)),
              shown AS (SELECT min(coalesce(pdb_model_number, 1)) AS model FROM ndb_struct_ntc_step
                         WHERE entry_id = (SELECT id FROM e))
         SELECT t.label_asym_id_1 AS label_1, t.label_seq_id_1 AS pos_1, t.label_asym_id_2 AS label_2, t.label_seq_id_2 AS pos_2,
                t.auth_asym_id_1 AS chain_1, t.auth_asym_id_2 AS chain_2,
                t.label_comp_id_1 AS comp_1, t.auth_seq_id_1 AS num_1, t.pdb_ins_code_1 AS ins_1,
                t.label_comp_id_2 AS comp_2, t.auth_seq_id_2 AS num_2, t.pdb_ins_code_2 AS ins_2,
                t.label_alt_id_1 AS alt_1, t.label_alt_id_2 AS alt_2,
                s.assigned_ntc AS ntc, s.assigned_cana AS cana, s.confal_score AS confal,
                s.cartesian_rmsd_closest_ntc_representative AS rmsd, s.closest_ntc AS closest
           FROM ndb_struct_ntc_step t
           JOIN ndb_struct_ntc_step_summary s ON s.entry_id = t.entry_id AND s.step_id = t.id
          WHERE t.entry_id = (SELECT id FROM e) AND coalesce(t.pdb_model_number, 1) = (SELECT model FROM shown)
          ORDER BY t.id`,
        [as_text(id).trim()]
    );
    return result.rows;
}

const NAPASCO_COUNTS = `number_of_basepairs AS pairs, number_of_preferred AS preferred, number_of_of_concern AS of_concern,
                        number_of_not_applicable AS not_applicable, number_of_unpaired AS unpaired`;

// NApair's NAPASCO score for the entry and for each model (12.10).
export async function entry_napasco(id, q = query) {
    let entry = "(SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1))";
    let [overall, models, unpaired] = await Promise.all([
        q(`SELECT napasco_global AS score, ${NAPASCO_COUNTS} FROM ndb_base_pair_overall WHERE entry_id = ${entry}`,
          [as_text(id).trim()]),
        q(`SELECT pdb_model_num AS model, napasco_global_model AS score, ${NAPASCO_COUNTS}
             FROM ndb_base_pair_overall_model WHERE entry_id = ${entry} ORDER BY pdb_model_num`, [as_text(id).trim()]),
        // The model the Base pairs section shows: the first with pairs (entry_base_pairs).
        // Tied to $1, not u.entry_id, so it runs once: per row it took 15 s on 6WLO.
        q(`SELECT u.label_asym_id AS label, u.label_seq_id AS pos, u.auth_asym_id AS chain,
                  u.label_comp_id || u.auth_seq_id || COALESCE(NULLIF(u.pdb_ins_code, '?'), '') AS res
             FROM ndb_base_unpaired_list u
            WHERE u.entry_id = ${entry}
              AND u.pdb_model_num = (SELECT coalesce(min(coalesce(l.pdb_model_num, 1)), 1)
                                       FROM ndb_base_pair_list l WHERE l.entry_id = ${entry})
            ORDER BY length(u.label_asym_id), u.label_asym_id, u.label_seq_id`, [as_text(id).trim()])]);
    return { overall: overall.rows[0] ?? null, models: models.rows, unpaired: unpaired.rows };
}

let references = null;

const all_references = () =>
    references ??= JSON.parse(readFileSync(new URL("./citations.json", import.meta.url), "utf8")).entries;

// Read at start-up: 47 MB, about a second in which the whole server waits, so not on a visitor's first entry (26.6).
export const warm_references = () => { all_references(); };

export async function entry_citation(id, q = query) {
    let result = await q(
        `SELECT c.title, c.journal_abbrev AS journal, c.journal_volume AS volume,
                c.page_first, c.page_last, c.year,
                c.pdbx_database_id_doi AS doi, c.pdbx_database_id_pubmed AS pubmed,
                COALESCE((SELECT json_agg(ca.name ORDER BY ca.ordinal, ca.id)
                            FROM citation_author ca
                           WHERE ca.entry_id = c.entry_id AND ca.citation_id = c.id),
                         '[]') AS authors
           FROM citation c
          WHERE UPPER(c.entry_id) = UPPER($1) AND c.id = 'primary'`,
        [as_text(id).trim()]
    );
    let c = result.rows[0];
    if (!c) return null;
    let r = all_references()[as_text(id).trim().toUpperCase()];
    // PMID -1 means none.
    let pubmed = c.pubmed > 0 ? String(c.pubmed) : null;
    let cited = r ? { ...r, source: "reference" } : {
        type: "article", source: "pdb",
        title: clean_title(c.title), authors: c.authors.map(pdb_author),
        journal: c.journal, journal_abbrev: c.journal, volume: c.volume, issue: null,
        page_first: c.page_first, page_last: c.page_last, year: c.year,
        doi: c.doi, pubmed, abstract: null, keywords: null
    };
    return {
        ...cited,
        pages:      [cited.page_first, cited.page_last].filter(Boolean).join("-") || null,
        doi_url:    cited.doi ? "https://doi.org/" + cited.doi : null,
        pubmed_url: cited.pubmed ? "https://pubmed.ncbi.nlm.nih.gov/" + cited.pubmed + "/" : null
    };
}

// Search time grows with the text's length; no reader types this much, a script could tie up the database.
export const TEXT_LIMIT = 500;

// The range columns are Postgres "real": past these the database errors (a 500) instead of answering.
const REAL_MAX = 3.4e38;
const REAL_MIN = 1.2e-38;

export function query_problem(query) {
    // A pasted list in Entry ID is counted in IDs, not characters (19.3): 100 IDs already fill 500.
    let list = id_parts(as_text(query.entry_id));
    if (list && list.length > ID_MAX) return `A list is limited to ${ID_MAX.toLocaleString("en")} IDs. Please shorten it.`;
    if (FILTERS.some((f) => f.kind === "text" && !(f.id_list && list) && as_text(query[f.key]).length > TEXT_LIMIT)) {
        return `Search text is limited to ${TEXT_LIMIT} characters. Please shorten it.`;
    }

    let page = as_text(query.page);

    if (page !== "" && (!/^[0-9]+$/.test(page) || Number(page) < 1)) {
        return "page must be a whole number of 1 or more";
    }

    for (const lo of FILTERS.filter((f) => f.kind === "range" && f.pair_with)) {
        let min = as_text(query[lo.key]);
        let max = as_text(query[lo.pair_with]);

        if (min !== "" && !Number.isFinite(Number(min))) return `${lo.key} must be a number`;
        if (max !== "" && !Number.isFinite(Number(max))) return `${lo.pair_with} must be a number`;
        for (const [key, text] of [[lo.key, min], [lo.pair_with, max]]) {
            let size = Math.abs(Number(text));
            if (size > REAL_MAX) return `${key} is too large`;
            if (size > 0 && size < REAL_MIN) return `${key} is too close to 0`;
        }
        if (min !== "" && max !== "" && Number(min) > Number(max)) {
            return `${lo.key} cannot be higher than ${lo.pair_with}`;
        }
    }

    return null;
}
// kind "ion" or "ligand" keeps only that side of the carbon split; none keeps both.
export async function ligand_suggestions(q = query, kind = null) {
    let only = kind === "ion" ? `AND ${IS_ION}` : kind === "ligand" ? `AND NOT ${IS_ION}` : "";
    let result = await q(
        `SELECT n.comp_id AS code, cc.name, count(DISTINCT n.entry_id)::int AS entries
           FROM pdbx_entity_nonpoly n
           LEFT JOIN chem_comp cc ON cc.id = n.comp_id
          WHERE n.comp_id NOT IN ${WATER} ${only}
          GROUP BY n.comp_id, cc.name
          ORDER BY entries DESC, n.comp_id`);
    return result.rows;
}

export async function nonstandard_suggestions(q = query) {
    let result = await q(
        `SELECT cc.id AS code, cc.name, cc.parent_comp_id AS parent, count(*)::int AS entries
           FROM doc d
           CROSS JOIN LATERAL unnest(string_to_array(d.residue_codes, ', ')) AS r(code)
           JOIN chem_comp cc ON cc.id = r.code AND cc.mon_nstd_flag = 'n'
          GROUP BY cc.id, cc.name, cc.parent_comp_id
          ORDER BY entries DESC, cc.id`);
    return result.rows;
}

// The Author name and Entity name dropdowns (25.2): the names on most entries first. Only the
// commonest, so the list stays small (the full archive has 24,540 authors and 30,321 molecule names);
// a rarer name still works when typed. Molecules only: ions, ligands and water have their own boxes.
const NAMES_SHOWN = 5000;
const NAME_ROWS = {
    authors: `SELECT name AS code, count(DISTINCT entry_id)::int AS entries
                FROM citation_author WHERE citation_id = 'primary' AND name IS NOT NULL
               GROUP BY name ORDER BY entries DESC, name LIMIT ${NAMES_SHOWN}`,
    entity_names: `SELECT pdbx_description AS code, count(DISTINCT entry_id)::int AS entries
                     FROM entity WHERE type = 'polymer' AND pdbx_description IS NOT NULL AND pdbx_description <> ''
                    GROUP BY pdbx_description ORDER BY entries DESC, pdbx_description LIMIT ${NAMES_SHOWN}`
};
const name_cache = {};

export async function name_suggestions(kind, q = query) {
    if (name_cache[kind] && Date.now() - name_cache[kind].at < BROWSE_TTL_MS) return name_cache[kind].rows;
    let rows = (await q(NAME_ROWS[kind])).rows;
    if (q === query) name_cache[kind] = { at: Date.now(), rows };
    return rows;
}

const ORGANISM_ROWS = {
    source_organisms: `SELECT s.taxid, s.organism, array_agg(DISTINCT s.entry_id) AS ids
                         FROM ${SOURCES_SQL} s
                        WHERE s.organism IS NOT NULL OR s.taxid IS NOT NULL GROUP BY 1, 2`,
    expression_hosts: `SELECT g.pdbx_host_org_ncbi_taxonomy_id AS taxid,
                              g.pdbx_host_org_scientific_name AS organism,
                              array_agg(DISTINCT g.entry_id) AS ids
                         FROM entity_src_gen g
                        WHERE g.pdbx_host_org_scientific_name IS NOT NULL
                           OR g.pdbx_host_org_ncbi_taxonomy_id IS NOT NULL
                        GROUP BY 1, 2`
};
const organism_cache = {};

export async function organism_suggestions(role, q = query) {
    if (organism_cache[role] && Date.now() - organism_cache[role].at < BROWSE_TTL_MS) {
        return organism_cache[role].rows;
    }
    let groups = (await q(ORGANISM_ROWS[role])).rows;

    // By name_key: "STREPTOMYCES" with no taxid is the same as Streptomyces. The taxonomy's
    // spelling wins, then one not in capitals.
    const shouting = (text) => text === text.toUpperCase();
    let names = new Map();
    for (const g of groups) {
        let t = g.taxid === null ? null : taxon(g.taxid);
        let code = t ? t.name : g.organism;
        if (!code) continue;
        let seen = names.get(name_key(code));
        let better = !seen || (t && !seen.known) || (!t && !seen.known && shouting(seen.code) && !shouting(code));
        if (better) names.set(name_key(code), { code, name: t ? t.common.join(", ") : "", known: !!t });
    }

    let rows = [...names.values()].map(({ code, name }) => {
        let lower = code.toLowerCase();
        let taxa = new Set(taxa_named(code));
        let ids = new Set();
        for (const g of groups) {
            if (taxa.has(g.taxid) || (g.organism ?? "").toLowerCase().includes(lower)) {
                g.ids.forEach((id) => ids.add(id));
            }
        }
        return { code, name, entries: ids.size };
    }).sort((a, b) => b.entries - a.entries || a.code.localeCompare(b.code));

    organism_cache[role] = { at: Date.now(), rows };
    return rows;
}

export async function pill_counts(q = query) {
    let counts = {};
    for (const f of FILTERS.filter((f) => f.count_by)) {
        let result = await q(`SELECT (${f.count_by}) AS value, count(*)::int AS n
                                FROM entry e GROUP BY 1`);
        counts[f.key] = Object.fromEntries(result.rows.map((r) => [r.value, r.n]));
    }
    return counts;
}

// Every sequence held in memory (Postgres took 120-290 ms); a hash of entity_poly tells when to rebuild.
export const SAME_SEQUENCE_CHECK_MS = 2000;
const SEQUENCE_SIGNATURE =
    `SELECT count(*)::text || ' ' || coalesce(sum(hashtext(entry_id || ' ' || entity_id || ' ' ||
            coalesce(type, '') || ' ' || coalesce(pdbx_seq_one_letter_code_can, ''))::bigint), 0)::text AS s
       FROM entity_poly`;
let seq_index = null;
let seq_checked = 0;
let seq_pending = null;

async function build_sequence_index(q) {
    let [signature, rows] = await Promise.all([
        q(SEQUENCE_SIGNATURE),
        q(`SELECT entry_id, entity_id, type, pdbx_seq_one_letter_code_can AS seq
             FROM entity_poly WHERE type ILIKE '%nucleotide%'`)
    ]);
    let by_key = new Map();
    let by_entity = new Map();
    for (const r of rows.rows) {
        let key = sequence_key(r.type, r.seq);
        if (!key) continue;
        by_entity.set(`${r.entry_id.toUpperCase()} ${r.entity_id}`, key);
        if (!by_key.has(key)) by_key.set(key, []);
        by_key.get(key).push({ entry: r.entry_id, entity: r.entity_id });
    }
    return { signature: signature.rows[0].s, by_key, by_entity };
}

export async function sequence_index(q = query, now = Date.now()) {
    if (seq_index && now - seq_checked < SAME_SEQUENCE_CHECK_MS) return seq_index;
    seq_pending ??= (async () => {
        try {
            let sig = (await q(SEQUENCE_SIGNATURE)).rows[0].s;
            if (!seq_index || seq_index.signature !== sig) seq_index = await build_sequence_index(q);
            seq_checked = Date.now();
            return seq_index;
        } finally {
            seq_pending = null;
        }
    })();
    return seq_pending;
}

export async function same_sequence_groups(id, q = query) {
    let index = await sequence_index(q);
    let upper = as_text(id).trim().toUpperCase();
    let groups = [];
    let done = new Set();
    let mine = [...index.by_entity.entries()].filter(([k]) => k.startsWith(upper + " "))
        .sort(([x], [y]) => x.localeCompare(y, "en", { numeric: true }));
    for (const [, key] of mine) {
        if (done.has(key)) continue;
        done.add(key);
        let members = index.by_key.get(key);
        if (!members.some((m) => m.entry.toUpperCase() !== upper)) continue;
        groups.push({ key, members: [...members].sort((a, b) =>
            (b.entry.toUpperCase() === upper) - (a.entry.toUpperCase() === upper) ||
            a.entry.localeCompare(b.entry) || a.entity.localeCompare(b.entity, "en", { numeric: true })) });
    }
    return groups;
}

export async function same_sequence_count(id, q = query) {
    let upper = as_text(id).trim().toUpperCase();
    let others = new Set();
    for (const g of await same_sequence_groups(id, q)) {
        for (const m of g.members) if (m.entry.toUpperCase() !== upper) others.add(m.entry);
    }
    return others.size;
}

export async function chain_sequence_key(entry, label, q = query) {
    let index = await sequence_index(q);
    let r = await q(`SELECT entry_id, entity_id FROM struct_asym WHERE upper(entry_id) = upper($1) AND id = $2`,
                    [as_text(entry).trim(), as_text(label).trim()]);
    if (!r.rows.length) return null;
    let { entry_id, entity_id } = r.rows[0];
    let key = index.by_entity.get(`${entry_id.toUpperCase()} ${entity_id}`);
    return key ? { key, entry: entry_id, entity: entity_id, label: as_text(label).trim() } : null;
}

export async function same_sequence_members(members, q = query) {
    let entries = [...new Set(members.map((m) => m.entry))];
    let [about, chains] = await Promise.all([
        q(`SELECT e.id AS entry, s.title,
                  (SELECT string_agg(x.method, ', ' ORDER BY x.ordinal) FROM exptl x WHERE x.entry_id = e.id) AS method,
                  ${RESOLUTION_SQL} AS resolution
             FROM entry e
             LEFT JOIN struct s ON s.entry_id = e.id
            WHERE e.id = ANY($1)`, [entries]),
        // Stored at load (migration 028): counting 200 to 500 entries' residues took 3 to 4.5 s.
        q(`SELECT n.entry_id AS entry, n.entity_id AS entity, n.asym_id AS label, n.auth, n.seen, n.length, n.confal
             FROM chain_numbers n
             JOIN unnest($1::text[], $2::text[]) AS m(entry, entity) ON n.entry_id = m.entry AND n.entity_id = m.entity
            WHERE n.entry_id = ANY($1)
            ORDER BY n.entry_id, length(n.asym_id), n.asym_id`,
          [members.map((m) => m.entry), members.map((m) => m.entity)])
    ]);
    let by_entry = new Map(about.rows.map((r) => [r.entry, { ...r, resolution: r.resolution === null ? null : Number(r.resolution) }]));
    return { about: by_entry, chains: chains.rows };
}

export async function chain_tracks(chains, q = query) {
    let entries = chains.map((c) => c.entry);
    let labels = chains.map((c) => c.label);
    let wanted = `JOIN unnest($1::text[], $2::text[]) AS w(entry, label)`;
    let [residues, pairs, steps] = await Promise.all([
        q(`SELECT s.entry_id AS entry, s.asym_id AS label, s.seq_id AS pos,
                  string_agg(DISTINCT s.mon_id, '/' ORDER BY s.mon_id) AS code,
                  min(s.pdb_seq_num::text || COALESCE(NULLIF(s.pdb_ins_code, ''), '')) AS num,
                  bool_or(s.auth_mon_id IS NOT NULL AND s.auth_mon_id NOT IN ('?', '')) AS seen,
                  min(COALESCE(c.parent_comp_id, s.mon_id)) AS parent,
                  bool_or(c.mon_nstd_flag = 'n') AS modified,
                  string_agg(DISTINCT c.name, ' / ') FILTER (WHERE c.mon_nstd_flag = 'n') AS chem
             FROM pdbx_poly_seq_scheme s
             ${wanted} ON s.entry_id = w.entry AND s.asym_id = w.label
             LEFT JOIN chem_comp c ON c.id = s.mon_id
            GROUP BY s.entry_id, s.asym_id, s.seq_id
            ORDER BY s.entry_id, s.asym_id, s.seq_id`, [entries, labels]),
        q(`WITH m AS MATERIALIZED (SELECT l.entry_id, min(coalesce(l.pdb_model_num, 1)) AS first_model
                        FROM ndb_base_pair_list l WHERE l.entry_id = ANY($1) GROUP BY l.entry_id),
              -- Both materialized: inlined, the planner guessed one pair per chain and looped past 15 s
              -- (8FZJ's group), or ran m again for every pair (1NJN, 11 s).
              l AS MATERIALIZED ${pairs_from("= ANY($1)", "unnest($1::text[], $2::text[]) AS w(entry, label)")},
              p AS (SELECT l.entry_id, l.asym_id_1 AS label, l.seq_id_1 AS pos_1, l.seq_id_2 AS pos_2,
                           l.lw_family AS family,
                           translate(regexp_replace(COALESCE(c1.parent_comp_id, l.comp_id_1), '^D(?=[ACGTU]$)', ''), 'T', 'U') AS base_1,
                           translate(regexp_replace(COALESCE(c2.parent_comp_id, l.comp_id_2), '^D(?=[ACGTU]$)', ''), 'T', 'U') AS base_2
                      FROM l
                      JOIN m ON m.entry_id = l.entry_id AND coalesce(l.pdb_model_number, 1) = m.first_model
                      LEFT JOIN chem_comp c1 ON c1.id = l.comp_id_1
                      LEFT JOIN chem_comp c2 ON c2.id = l.comp_id_2
                     WHERE l.asym_id_2 = l.asym_id_1
                       AND COALESCE(l.struct_oper_id_1, '1') = '1' AND COALESCE(l.struct_oper_id_2, '1') = '1')
           SELECT entry_id AS entry, label, pos_1, pos_2, family,
                  CASE WHEN family <> 'cWW' THEN 'nc'
                       WHEN least(base_1, base_2) || greatest(base_1, base_2) IN ('CG', 'AU') THEN 'wc'
                       WHEN least(base_1, base_2) || greatest(base_1, base_2) = 'GU' THEN 'gu'
                       ELSE 'nc' END AS kind
             FROM p`, [entries, labels]),
        // Steps gathered first: the planned join ran past 15 s for 5UYM's tRNA group.
        q(`WITH m AS (SELECT t.entry_id, min(coalesce(t.pdb_model_number, 1)) AS first_model
                        FROM ndb_struct_ntc_step t WHERE t.entry_id = ANY($1) GROUP BY t.entry_id),
              t AS MATERIALIZED (
                SELECT t.id, t.entry_id, t.pdb_model_number, t.label_asym_id_1, t.label_seq_id_1, t.label_seq_id_2,
                       t.label_alt_id_1, t.label_alt_id_2
                  FROM ndb_struct_ntc_step t
                  ${wanted} ON t.entry_id = w.entry AND t.label_asym_id_1 = w.label
                 WHERE t.entry_id = ANY($1)
                   AND t.label_asym_id_2 = t.label_asym_id_1 AND t.label_seq_id_2 = t.label_seq_id_1 + 1)
           SELECT DISTINCT ON (t.entry_id, t.label_asym_id_1, t.label_seq_id_1)
                  t.entry_id AS entry, t.label_asym_id_1 AS label, t.label_seq_id_1 AS pos_1, t.label_seq_id_2 AS pos_2,
                  s.assigned_ntc AS ntc, s.assigned_cana AS cana, s.confal_score AS confal
             FROM t
             JOIN m ON m.entry_id = t.entry_id AND coalesce(t.pdb_model_number, 1) = m.first_model
             JOIN ndb_struct_ntc_step_summary s ON s.entry_id = t.entry_id AND s.step_id = t.id
            ORDER BY t.entry_id, t.label_asym_id_1, t.label_seq_id_1,
                     coalesce(t.label_alt_id_1, ''), coalesce(t.label_alt_id_2, ''), t.id`, [entries, labels])
    ]);
    let out = new Map(chains.map((c) => [`${c.entry} ${c.label}`, { residues: [], pairs: [], steps: [] }]));
    for (const [kind, rows] of [["residues", residues.rows], ["pairs", pairs.rows], ["steps", steps.rows]]) {
        for (const r of rows) out.get(`${r.entry} ${r.label}`)?.[kind].push(r);
    }
    return out;
}

const chain_id = (c) => `${c.entry}:${c.label}`;
const chain_title = (c) => `${c.entry} ${c.auth ?? c.label}`;
export const mean_confal = (steps) => {
    let sure = steps.filter((s) => s.ntc && s.ntc !== "NANT" && s.confal !== null).map((s) => Number(s.confal));
    return sure.length ? Math.round(sure.reduce((x, y) => x + y, 0) / sure.length) : null;
};

// The table's order: this page, then best resolution, then id (client/src/sameSeq.js sortedEntries).
const entry_order = (x, y) => (y.this - x.this) || ((x.resolution ?? Infinity) - (y.resolution ?? Infinity)) ||
    x.entry.localeCompare(y.entry);

const summary_of = (ref, ref_tracks, c, t) => {
    let s = compare_chains({ name: chain_title(ref), ...ref_tracks }, { name: chain_title(c), ...t }, { picture: false }).summary;
    return { verdict: s.verdict, headline: s.headline, differences: s.differences };
};

// Every entry with the sequence, and the best model of all, from each chain's stored numbers.
// No chain is compared here: a ribosome chain has 200 to 500 others, and comparing even ten
// reads tens of thousands of steps and pairs. The page asks same_sequence_summaries for the rows it shows.
export async function same_sequence(id, q = query) {
    let upper = as_text(id).trim().toUpperCase();
    let groups = await Promise.all((await same_sequence_groups(id, q)).map(async (g) => {
        let { about, chains } = await same_sequence_members(g.members, q);
        if (!chains.length) return null;
        let [type, seq] = g.key.split("\n");
        let ref = chains.find((c) => c.entry.toUpperCase() === upper) ?? chains[0];
        let rows = chains.map((c) => {
            let a = about.get(c.entry) ?? {};
            return { id: chain_id(c), entry: c.entry, label: c.label, auth: c.auth, name: chain_title(c),
                     seen: c.seen, length: c.length, confal: c.confal,
                     resolution: a.resolution ?? null, summary: null };
        });
        let best = [...rows].sort(best_rank)[0];
        let entries = [];
        for (const r of rows) {
            let e = entries.find((x) => x.entry === r.entry);
            if (!e) {
                let a = about.get(r.entry) ?? {};
                e = { entry: r.entry, title: a.title ?? null, method: a.method ?? null, resolution: a.resolution ?? null,
                      this: r.entry.toUpperCase() === upper, chains: [] };
                entries.push(e);
            }
            e.chains.push(r);
        }
        return { kind: POLY_KINDS[type] ?? "Other", type, length: seq.length,
                 ref: chain_id(ref), best: best.id, entries: entries.sort(entry_order) };
    }));
    return groups.filter(Boolean);
}

// The next rows of a same-sequence table: each chain compared with ref, keyed ENTRY:LABEL.
// Chains without ref's sequence are left out.
export async function same_sequence_summaries(ref_id, ids, q = query) {
    let parse = (s) => { let [entry, label] = as_text(s).split(":"); return { entry: (entry ?? "").trim().toUpperCase(), label: (label ?? "").trim() }; };
    let want = [parse(ref_id), ...ids.map(parse)];
    let index = await sequence_index(q);
    let r = await q(`SELECT a.entry_id AS entry, a.id AS label, a.entity_id AS entity
                       FROM struct_asym a JOIN unnest($1::text[], $2::text[]) AS w(entry, label)
                         ON a.entry_id = w.entry AND a.id = w.label
                      WHERE a.entry_id = ANY($1)`, [want.map((w) => w.entry), want.map((w) => w.label)]);
    let key_of = (x) => index.by_entity.get(`${x.entry.toUpperCase()} ${x.entity}`);
    let ref_row = r.rows.find((x) => x.entry === want[0].entry && x.label === want[0].label);
    let key = ref_row && key_of(ref_row);
    if (!key) return {};
    let same = r.rows.filter((x) => key_of(x) === key);
    let { chains } = await same_sequence_members(same.map((x) => ({ entry: x.entry, entity: x.entity })), q);
    let pick = (x) => chains.find((c) => c.entry === x.entry && c.label === x.label);
    let ref = pick(ref_row);
    let others = same.filter((x) => x !== ref_row).map(pick).filter(Boolean);
    let tracks = await chain_tracks([ref, ...others], q);
    let ref_tracks = tracks.get(`${ref.entry} ${ref.label}`);
    return Object.fromEntries(others.map((c) => [chain_id(c), summary_of(ref, ref_tracks, c, tracks.get(`${c.entry} ${c.label}`))]));
}

export async function compare_same_sequence(a_id, b_id, q = query) {
    let parse = (s) => { let [entry, label] = as_text(s).split(":"); return [entry ?? "", label ?? ""]; };
    let [a, b] = await Promise.all([chain_sequence_key(...parse(a_id), q), chain_sequence_key(...parse(b_id), q)]);
    if (!a || !b) return null;
    if (a.key !== b.key) return false;
    let { chains } = await same_sequence_members([{ entry: a.entry, entity: a.entity }, { entry: b.entry, entity: b.entity }], q);
    let find = (x) => chains.find((c) => c.entry === x.entry && c.label === x.label);
    let [ca, cb] = [find(a), find(b)];
    if (!ca || !cb) return null;
    let tracks = await chain_tracks([ca, cb], q);
    let result = compare_chains({ name: chain_title(ca), ...tracks.get(`${ca.entry} ${ca.label}`) },
                                { name: chain_title(cb), ...tracks.get(`${cb.entry} ${cb.label}`) });
    return { ...result, ids: [chain_id(ca), chain_id(cb)] };
}
