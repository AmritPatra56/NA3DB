import test, { after } from "node:test";
import assert from "node:assert";
import { close } from "./db.js";
import entries from "./entries.json" with { type: "json" };
import { find_entry, entry_ref, export_entries, export_molecules, count_entries, search_entries, query_problem, nonstandard_suggestions, ligand_suggestions,
         build_where, search_units, is_exact, author_form, clean_text, ENTRY_JOINS } from "./search.js";
import { taxa_exactly_named } from "./taxonomy.js";
import { SORTS, DEFAULT_SORT, sort_by,
         columns_answering, columns_for,
         PAGE_SIZE_SUGGESTIONS, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE,
         page_size_from, MATCH_MODES, DEFAULT_MATCH, match_mode, RESOLUTION_SQL, sequence_pattern, plain_sequence } from "./filters.js";
import { query, transaction, close as close_db } from "./db.js";

after(() => close_db());

test("finds an entry by its exact id", async () => {
    assert.equal((await find_entry("4TNA")).pdb_id, "4TNA");
});

test("ignores case, because 4tna and 4TNA are the same structure", async () => {
    assert.equal((await find_entry("4tna")).pdb_id, "4TNA");
});

test("returns undefined for an id that does not exist", async () => {
    assert.equal(await find_entry("ZZZZ"), undefined);
});

test("the quick lookup gives the same id and title as the full one", async () => {
    let full = await find_entry("4tna");
    assert.deepEqual(await entry_ref("4tna"), { pdb_id: full.pdb_id, title: full.title });
    assert.equal(await entry_ref("ZZZZ"), undefined);
    assert.equal((await entry_ref(" 4TNA\u0000")).pdb_id, "4TNA");
});

test("no filters returns every entry", async () => {
    assert.equal((await export_entries({})).total, entries.length);
});

test("an unknown parameter is ignored", async () => {
    assert.deepEqual(await export_entries({ nonsense: "x" }),
                     await export_entries({}));
});

const text_cases = [
    ["entry_id",        "tna",      (e) => e.pdb_id],
    ["author_name",     "hingerty", (e) => e.author],
    ["source_organism", "sacch",    (e) => e.source_organism]
];

async function every_result(params) {
    let rows = [];
    for (let page = 1; page <= (await search_entries(params)).pages; page++) {
        rows.push(...(await search_entries({ ...params, page: String(page) })).results);
    }
    return rows;
}

for (const [field, value, read] of text_cases) {
    test(`${field} matches anywhere in the text, ignoring case`, async () => {
        let found = await every_result({ [field]: value });

        assert.ok(found.length > 0, "the test value should match something");

        for (const entry of found) {
            assert.ok(read(entry).toLowerCase().includes(value.toLowerCase()));
        }
    });

    test(`${field} gives the same answer in upper case`, async () => {
        assert.deepEqual(await export_entries({ [field]: value }),
                         await export_entries({ [field]: value.toUpperCase() }));
    });
}

test("a pill filter keeps only the chosen values", async () => {
    let found = (await export_entries({ polymer_type: "RNA" })).results;

    assert.ok(found.length > 0);
    for (const entry of found) assert.equal(entry.polymer_type, "RNA");
});

test("two pills mean either one, and nothing else", async () => {
    let a = "SOLUTION NMR";
    let b = "X-RAY DIFFRACTION";

    let only_a = (await export_entries({ experimental_method: a })).total;
    let only_b = (await export_entries({ experimental_method: b })).total;
    let either = await export_entries({ experimental_method: `${a},${b}` });

    assert.equal(either.total, only_a + only_b);

    assert.ok(either.total < entries.length, "two pills should not match everything");

    for (const entry of either.results) {
        assert.ok([a, b].includes(entry.method));
    }
});

test("two different filters must both hold", async () => {
    let found = (await export_entries({
        entry_id: "tna",
        polymer_type: "RNA"
    })).results;

    for (const entry of found) {
        assert.ok(entry.pdb_id.toLowerCase().includes("tna"));
        assert.equal(entry.polymer_type, "RNA");
    }
});

test("a confal filter matches nothing while DNATCO data is missing", async () => {
    assert.equal((await export_entries({ confal_min: "0" })).total, 0);
});

test("a page holds no more than the page size", async () => {
    let first = await search_entries({});

    assert.equal(first.results.length, first.page_size);
    assert.equal(first.page, 1);
});

test("pages is the total divided by page size, rounded up", async () => {
    let r = await search_entries({});

    assert.equal(r.pages, Math.ceil(r.total / r.page_size));
});

test("the last page is reachable when the total does not divide evenly", async () => {
    let query = { source_organism: "sacch" };
    let r = await search_entries(query);

    assert.ok(r.total % r.page_size !== 0,
        "this filter must leave a remainder, or the test proves nothing");

    assert.equal(r.pages, Math.ceil(r.total / r.page_size));

    let last = await search_entries({ ...query, page: String(r.pages) });
    assert.ok(last.results.length > 0, "the last page must hold the remainder");

    let past = await search_entries({ ...query, page: String(r.pages + 1) });
    assert.equal(past.page, r.pages, "a page after the last is the last page (19.9)");
});

test("walking every page yields every entry exactly once, in order", async () => {
    let all = (await export_entries({})).results.map((e) => e.pdb_id);
    let walked = (await every_result({})).map((e) => e.pdb_id);

    assert.deepEqual(walked, all);
});

test("a page past the end shows the last page and the true total (19.9)", async () => {
    let r = await search_entries({ page: "999" });
    let last = await search_entries({ page: String(r.pages) });

    assert.equal(r.page, r.pages);
    assert.deepEqual(r.results.map((e) => e.pdb_id), last.results.map((e) => e.pdb_id));
    assert.equal(r.total, entries.length);
    assert.equal(r.pages, Math.ceil(entries.length / r.page_size));
});

test("a page number too long for the database still shows the last page (19.9)", async () => {
    let r = await search_entries({ page: "99999999999999999999" });

    assert.equal(r.page, r.pages);
    assert.ok(r.results.length > 0);
});

test("with nothing found the page stays 1", async () => {
    let r = await search_entries({ q: "zzzqqqnothing", page: "7" });

    assert.equal(r.total, 0);
    assert.equal(r.page, 1);
});

const bad_pages = ["abc", "0", "-5", "", "999999999999", "99999999999999999999"];

for (const value of bad_pages) {
    test(`page="${value}" never crashes and never returns a broken page`, async () => {
        let r = await search_entries({ page: value });

        assert.ok(Number.isInteger(r.page) && r.page >= 1);
        assert.ok(Array.isArray(r.results));
    });
}

test("results come back in id order when nothing asks otherwise", async () => {
    let ids = (await export_entries({})).results.map((e) => e.pdb_id);
    let expected = [...ids].sort((a, b) => a.localeCompare(b));

    assert.deepEqual(ids, expected);
    assert.equal(DEFAULT_SORT.key, "id_asc");
});

test("the first page starts at the first id overall", async () => {
    let all_ids = entries.map((e) => e.pdb_id).sort((a, b) => a.localeCompare(b));

    assert.equal((await search_entries({})).results[0].pdb_id, all_ids[0]);
});

test("export returns every match, not one page", async () => {
    let r = await export_entries({});

    assert.equal(r.results.length, entries.length);
    assert.ok(r.results.length > (await search_entries({})).page_size);
});

test("export is not truncated at this size", async () => {
    assert.equal((await export_entries({})).truncated, false);
});

test("the largest and smallest numbers accepted still search (20.13)", async () => {
    for (const q of [{ confal_min: "1e30" }, { resolution_max: "1e-30" }, { confal_min: "0" }]) {
        assert.equal(query_problem(q), null, JSON.stringify(q));
        await search_entries(q);
    }
});

test("a query with nothing wrong returns null", () => {
    assert.equal(query_problem({}), null);
    assert.equal(query_problem({ page: "2", confal_min: "2", confal_max: "9" }), null);
});

const bad_queries = [
    [{ page: "abc" },                      /whole number/],
    [{ page: "0" },                        /whole number/],
    [{ page: "-1" },                       /whole number/],
    [{ page: "2.9" },                      /whole number/],
    [{ confal_min: "x" },                  /confal_min must be a number/],
    [{ confal_max: "y" },                  /confal_max must be a number/],
    [{ confal_min: "9", confal_max: "2" }, /cannot be higher/],
    [{ napasco_min: "x" },                 /napasco_min must be a number/],
    [{ napasco_min: "90", napasco_max: "10" }, /cannot be higher/],
    [{ resolution_min: "2.0A" },             /resolution_min must be a number/],
    [{ resolution_max: "Infinity" },         /resolution_max must be a number/],
    [{ resolution_min: "3", resolution_max: "2" }, /resolution_min cannot be higher than resolution_max/],
    [{ em_resolution_max: "3 Å" },           /em_resolution_max must be a number/],
    [{ xray_resolution_min: "3", xray_resolution_max: "2" }, /xray_resolution_min cannot be higher than xray_resolution_max/],
    // Past what the database's numbers hold: a message, not "Something went wrong" (Michaela, 20.13).
    [{ confal_min: "1e39" },                 /confal_min is too large/],
    [{ confal_max: "-1e39" },                /confal_max is too large/],
    [{ resolution_max: "1e-50" },            /resolution_max is too close to 0/]
];

for (const [query, expected] of bad_queries) {
    test(`rejects ${JSON.stringify(query)}`, () => {
        assert.match(query_problem(query), expected);
    });
}

test("search text is capped at 500 characters in every text field (10.32)", () => {
    let long = "a".repeat(501);
    for (const key of ["q", "entry_id", "author_name", "assigned_ntc", "source_organism", "ligand"]) {
        assert.equal(query_problem({ [key]: long }), "Search text is limited to 500 characters. Please shorten it.", key);
    }
    assert.equal(query_problem({ q: "a".repeat(500) }), null, "500 is still fine");
    assert.equal(query_problem({ q: ["a", long] }), null, "only the first value is read, as as_text does");
});

test("Entry ID holds a pasted list of up to 1,000 IDs, past the 500 characters (19.3)", () => {
    const ids = (n) => Array.from({ length: n }, (_, i) => `${1 + (i % 9)}${(i + 4096).toString(36).toUpperCase().padStart(3, "A").slice(-3)}`);
    assert.equal(query_problem({ entry_id: ids(300).join(",") }), null, "300 IDs");
    assert.equal(query_problem({ entry_id: ids(1000).join(", ") }), null, "1,000 IDs");
    assert.equal(query_problem({ entry_id: ids(1001).join(",") }), "A list is limited to 1,000 IDs. Please shorten it.");
    assert.equal(query_problem({ entry_id: ids(150).join(",") + ",hello" }), "Search text is limited to 500 characters. Please shorten it.",
                 "not all IDs: the usual cap");
    assert.equal(query_problem({ q: ids(150).join(",") }), "Search text is limited to 500 characters. Please shorten it.",
                 "only Entry ID takes long lists");
});

test("the gate and the floor disagree on purpose", async () => {
    assert.ok(query_problem({ page: "2.9" }), "the gate should reject a fractional page");
    assert.equal((await search_entries({ page: "2.9" })).page, 2);
});

async function count(filters) {
    let { where, values } = build_where(filters);
    let r = await query(`SELECT count(*) AS n FROM entry e WHERE ${where}`, values);
    return Number(r.rows[0].n);
}

const text_answers = [
    [{},                                             120],
    [{ entry_id: "tna" },                              2],
    [{ entry_id: "TNA" },                              2],
    [{ author_name: "hingerty" },                      1],
    [{ source_organism: "sacch" },                    11],
    [{ entity_name: "tRNA" },                         16],
    [{ nonstandard_residue: "PSU" },                  10],
    [{ assigned_ntc: "AA00" },                         0],
    [{ entry_id: "tna", source_organism: "sacch" },    2]
];

for (const [filters, expected] of text_answers) {
    test(`SQL filter ${JSON.stringify(filters)} matches the JSON answer`, async () => {
        assert.equal(await count(filters), expected);
    });
}

// 20.12: '%BB00%' read every step of every entry (14.6 million) and hit the 15 s limit on
// live. A start of the class uses the (assigned_ntc, entry_id) index; "aa" finds the AA family.
test("Assigned NtC matches the start of the class, in capitals", () => {
    assert.deepEqual(build_where({ assigned_ntc: " bb0 " }).values, ["BB0%"]);
    assert.match(build_where({ assigned_ntc: "BB00" }).where, /assigned_ntc LIKE \$1/);
    for (const odd of ["%", "B_00", "AA 00", "AA000000X"]) {
        assert.match(build_where({ assigned_ntc: odd }).where, /FALSE/, `${odd} is no class`);
    }
});

test("Assigned NtC finds a class and its family, not a class that only contains the text", async () => {
    const ROLLBACK = new Error("rollback");
    let found = {};
    try {
        await transaction(async (q) => {
            await q(`INSERT INTO entry (id) VALUES ('ZZ96')`);
            await q(`INSERT INTO ndb_struct_ntc_step (id, entry_id, pdb_model_number) VALUES (1, 'ZZ96', 1)`);
            await q(`INSERT INTO ndb_struct_ntc_step_summary (step_id, entry_id, assigned_ntc) VALUES (1, 'ZZ96', 'BB00')`);
            for (const asked of ["BB00", "bb00", "BB", "B00", "BB01"]) {
                let { where, values } = build_where({ assigned_ntc: asked });
                let r = await q(`SELECT count(*) AS n FROM entry e WHERE e.id = 'ZZ96' AND ${where}`, values);
                found[asked] = Number(r.rows[0].n);
            }
            throw ROLLBACK;
        });
    } catch (err) {
        if (err !== ROLLBACK) throw err;
    }
    assert.deepEqual(found, { BB00: 1, bb00: 1, BB: 1, B00: 0, BB01: 0 });
});

test("a filter with no value is left out of the WHERE entirely", () => {
    assert.deepEqual(build_where({}), { where: "TRUE", values: [] });
});

test("placeholders are numbered in the order the values were added", () => {
    let built = build_where({ entry_id: "tna", source_organism: "sacch" });

    assert.match(built.where, /\$1/);
    assert.match(built.where, /\$2/);
    assert.match(built.where, /\$3/);
    assert.deepEqual(built.values, ["%tna%", "%sacch%", []]);
});

test("a value never reaches the SQL text", () => {
    let built = build_where({ entry_id: "' OR '1'='1" });

    assert.ok(!built.where.includes("OR '1'='1"), "the value must stay a parameter");
    assert.deepEqual(built.values, ["%' OR '1'='1%"]);
});

const pill_answers = [
    [{ polymer_type: "RNA" },                                     60],
    [{ polymer_type: "Protein/RNA" },                             60],
    [{ polymer_type: "RNA,Protein/RNA" },                        120],
    [{ polymer_type: "DNA" },                                      0],
    [{ polymer_type: "Nucleic acid" },                            60],
    [{ polymer_type: "Protein/NA" },                              60],
    [{ polymer_type: "Nucleic acid,Protein/NA" },                120],
    [{ polymer_type: "any" },                                    120],
    [{ experimental_method: "SOLUTION NMR" },                      3],
    [{ experimental_method: "SOLUTION NMR,X-RAY DIFFRACTION" },   68],
    [{ monomer_flag: "Standard" },                                87],
    [{ monomer_flag: "Non-Standard" },                            33],
    [{ confal_min: "0" },                                          0],
    [{ confal_max: "100" },                                        0],
    [{ napasco_min: "0" },                                         0],
    [{ napasco_max: "100" },                                       0],
    [{ entry_id: "tna", monomer_flag: "Non-Standard" },            2]
];

for (const [filters, expected] of pill_answers) {
    test(`SQL filter ${JSON.stringify(filters)} matches the JSON answer`, async () => {
        assert.equal(await count(filters), expected);
    });
}

test("method pills are written in only when known", () => {
    let built = build_where({ experimental_method: "SOLUTION NMR,X-RAY DIFFRACTION" });
    assert.equal(built.values.length, 0);
    assert.match(built.where, /x\.method IN \('X-RAY DIFFRACTION', 'SOLUTION NMR'\)/);

    let odd = build_where({ experimental_method: "X-RAY DIFFRACTION:2-2.5,EPR') OR TRUE --" });
    assert.ok(!odd.where.includes("OR TRUE"));
    assert.match(odd.where, /x\.method = 'X-RAY DIFFRACTION' AND EXISTS/);
    assert.match(build_where({ experimental_method: "x' OR '1'='1" }).where, /^\s*FALSE\s*$/);
});

test("q finds what each dedicated filter finds", async () => {
    const branches = [
        ["tna",      { entry_id: "tna" }],
        ["Hingerty", { author_name: "Hingerty" }],
        ["sacch",    { source_organism: "sacch" }],
        ["DNA",      { entity_name: "DNA" }]
    ];

    for (const [term, equivalent] of branches) {
        let via_q  = await search_entries({ q: term });
        let direct = await search_entries(equivalent);

        assert.ok(direct.total > 0, `${term} should match something directly`);
        assert.ok(via_q.total >= direct.total,
                  `q="${term}" found ${via_q.total}, fewer than the ${direct.total} ` +
                  `its own filter finds, so a branch of the OR is missing`);
    }
});

test("q matches a title, which has no filter of its own", async () => {
    let r = await search_entries({ q: "tRNA" });
    let by_entity = await search_entries({ entity_name: "tRNA" });

    assert.ok(r.total > by_entity.total,
              "q should reach titles that entity_name cannot");
});

test("q finding nothing is an empty result, not an error", async () => {
    let r = await search_entries({ q: "ZZZZ-no-such-thing" });

    assert.equal(r.total, 0);
    assert.deepEqual(r.results, []);
});

test("a % or _ typed in the box stays literal", async () => {
    let pct = await search_entries({ q: "%" });

    assert.equal(pct.total, 0, "% must not act as a wildcard");
});

test("the box takes one typed value and matches it two ways", async () => {
    let built = build_where({ q: "z-dna" });

    assert.deepEqual(built.values, ["%z-dna%", "%zdna%", []]);
    assert.equal((built.where.match(/\$1/g) || []).length, 3);
    assert.equal((built.where.match(/\$2/g) || []).length, 1);
    assert.equal((built.where.match(/\$3/g) || []).length, 1);
});

test("punctuation in the box is optional", async () => {
    let hyphen = await search_entries({ q: "Z-DNA" });
    let without = await search_entries({ q: "zdna" });

    assert.ok(hyphen.total > 0, "the example needs hits to be worth checking");
    assert.equal(without.total, hyphen.total, "zdna should find Z-DNA");
    assert.deepEqual(without.results.map((e) => e.pdb_id).sort(),
                     hyphen.results.map((e) => e.pdb_id).sort());
});

test("dropping punctuation does not run neighbouring words together", async () => {
    let trna = await export_entries({ q: "tRNA" });
    let adna = await export_entries({ q: "adna" });

    assert.ok(!trna.results.some((e) => e.pdb_id === "9IBC"),
              "9IBC has no tRNA in it, only \"dependent RNA\"");
    assert.ok(!adna.results.some((e) => e.pdb_id === "1BDN"),
              "1BDN has no A-DNA in it, only \"of A DNA\"");
});

test("a search with nothing alphanumeric in it still finds nothing", async () => {
    assert.equal((await search_entries({ q: "%" })).total, 0);
    assert.equal((await search_entries({ q: "---" })).total, 0);
});

test("every result carries its authors and journal, not just the detail view", async () => {
    let page = await search_entries({});

    assert.ok(page.results.length > 0);

    for (const entry of page.results) {
        assert.ok("all_authors" in entry, `${entry.pdb_id} has no all_authors`);
        assert.ok("published" in entry, `${entry.pdb_id} has no published`);
    }

    let named = page.results.filter((e) => e.all_authors || e.author);
    assert.ok(named.length > 0, "some entry should name an author");
});

test("a filter in use names the column that explains the match", () => {
    assert.deepEqual(columns_answering({}), []);
    assert.deepEqual(columns_answering({ q: "tRNA" }), []);

    assert.deepEqual(columns_answering({ assigned_ntc: "AA00" }), ["assigned_ntc"]);
    assert.deepEqual(columns_answering({ confal_min: "60" }), ["confal_score"]);
    assert.deepEqual(columns_answering({ confal_max: "90" }), ["confal_score"]);
    assert.deepEqual(columns_answering({ napasco_min: "20" }), ["napasco_score"]);
    assert.deepEqual(columns_answering({ monomer_flag: "Standard" }), ["monomer_flag"]);

    assert.deepEqual(columns_answering({ confal_min: "60", confal_max: "90" }),
                     ["confal_score"]);
});

test("a filter left blank explains nothing", () => {
    assert.deepEqual(columns_answering({ assigned_ntc: "" }), []);
    assert.deepEqual(columns_answering({ confal_min: "", monomer_flag: "" }), []);
});

test("the extra columns come back in registry order, not the order asked for", () => {
    let plain = columns_for("card").map((c) => c.key);

    let asked = columns_for("card", ["monomer_flag", "assigned_ntc"]).map((c) => c.key);

    assert.equal(asked.length, plain.length + 2);
    assert.deepEqual(asked.slice(-2), ["assigned_ntc", "monomer_flag"]);

    assert.deepEqual(asked.filter((k) => plain.includes(k)), plain);
});

test("an unknown match mode falls back to contains", () => {
    for (const mode of MATCH_MODES) assert.equal(match_mode(mode.key), mode.key);

    for (const bad of ["nonsense", "", null, undefined, "EXCLUDES", "1"]) {
        assert.equal(match_mode(bad), DEFAULT_MATCH);
    }
});

test("contains and excludes partition the whole table", async () => {
    let all = (await search_entries({})).total;

    for (const term of ["tna", "DNA", "a", "ZZZZ-no-such-thing"]) {
        let yes = (await search_entries({ q: term })).total;
        let no  = (await search_entries({ q: term, match: "excludes" })).total;

        assert.equal(yes + no, all,
                     `"${term}": ${yes} + ${no} should be every entry`);
    }
});

test("they match disjoint sets, not merely matching counts", async () => {
    let yes = await export_entries({ q: "tna" });
    let no  = await export_entries({ q: "tna", match: "excludes" });

    let kept = new Set(yes.results.map((e) => e.pdb_id));

    for (const entry of no.results) {
        assert.ok(!kept.has(entry.pdb_id),
                  `${entry.pdb_id} is in both halves`);
    }
});

test("excludes with an empty box excludes nothing", async () => {
    let all = (await search_entries({})).total;

    assert.equal((await search_entries({ q: "", match: "excludes" })).total, all);
    assert.equal((await search_entries({ match: "excludes" })).total, all);
});

test("every filter is negatable, not only the box", async () => {
    let all = (await search_entries({})).total;

    for (const filters of [{ entry_id: "tna" },
                           { source_organism: "sacch" },
                           { experimental_method: "X-RAY DIFFRACTION" },
                           { polymer_type: "RNA" },
                           { monomer_flag: "Standard" },
                           { confal_min: "80" }]) {
        let yes = (await search_entries(filters)).total;
        let no  = (await search_entries({ ...filters, match: "excludes" })).total;

        assert.equal(no, all - yes,
                     `${JSON.stringify(filters)}: excludes should be everything else`);
    }
});

test("a filter and the box are inverted together, as one search", async () => {
    let all = (await search_entries({})).total;
    let both = { q: "tRNA", experimental_method: "X-RAY DIFFRACTION" };

    let yes = (await search_entries(both)).total;
    let no  = (await search_entries({ ...both, match: "excludes" })).total;

    assert.equal(yes + no, all, `${yes} + ${no} should be every entry`);

    let xray = (await search_entries({ experimental_method: both.experimental_method })).total;
    let only_one = xray - yes;

    assert.ok(only_one > 0, "the example needs rows matching exactly one of the two");
    assert.ok(no >= only_one, `${only_one} rows match only the filter and must be in excludes`);
});

test("excluding a filter and the box keeps the halves disjoint", async () => {
    let both = { q: "tRNA", experimental_method: "X-RAY DIFFRACTION" };

    let yes = await export_entries(both);
    let no  = await export_entries({ ...both, match: "excludes" });

    let kept = new Set(yes.results.map((e) => e.pdb_id));

    for (const entry of no.results) {
        assert.ok(!kept.has(entry.pdb_id), `${entry.pdb_id} is in both halves`);
    }
});

test("the search document has exactly one row per entry", async () => {
    let missing = await query(`SELECT e.id FROM entry e
        LEFT JOIN doc d ON d.id = e.id WHERE d.id IS NULL LIMIT 5`);
    let orphan = await query(`SELECT d.id FROM doc d
        LEFT JOIN entry e ON e.id = d.id WHERE e.id IS NULL LIMIT 5`);

    assert.deepEqual(missing.rows, [],
        "entries missing from doc: REFRESH MATERIALIZED VIEW CONCURRENTLY doc");
    assert.deepEqual(orphan.rows, [], "doc holds entries that no longer exist");
});

test("the search document still agrees with the tables it was built from", async () => {
    let drift = await query(`
        SELECT d.id FROM doc d
         WHERE d.title IS DISTINCT FROM
               (SELECT st.title FROM struct st WHERE st.entry_id = d.id)
         LIMIT 5`);

    assert.deepEqual(drift.rows, [], "doc is stale against struct.title");
});

test("the document's residues answer the same question the filter does", async () => {
    for (const code of ["PSU", "H2U", "5MU"]) {
        let viaFilter = (await search_entries({ nonstandard_residue: code })).total;
        let viaDoc = Number((await query(
            `SELECT count(*) AS n FROM doc WHERE residues ILIKE $1`, [`%${code}%`])).rows[0].n);

        assert.equal(viaDoc, viaFilter, `${code}: doc says ${viaDoc}, the filter says ${viaFilter}`);
    }
});

test("a quoted phrase spanning the title and the authors matches nothing", async () => {
    let rows = (await query(`
        SELECT d.id,
               (SELECT st.title FROM struct st WHERE st.entry_id = d.id) AS title,
               (SELECT string_agg(DISTINCT ca.name, ' ') FROM citation_author ca
                 WHERE ca.entry_id = d.id) AS authors
          FROM doc d
         WHERE (SELECT st.title FROM struct st WHERE st.entry_id = d.id) IS NOT NULL
           AND (SELECT count(*) FROM citation_author ca WHERE ca.entry_id = d.id) > 0
         ORDER BY d.id LIMIT 5`)).rows;

    assert.ok(rows.length > 0, "the seed needs entries with both a title and an author");

    let flatten = (t) => String(t).toLowerCase()
                                  .replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
    let checked = 0;

    for (const row of rows) {
        let lastOfTitle = flatten(row.title).split(" ").pop();
        let firstOfAuthors = flatten(row.authors).split(" ")[0];
        if (!lastOfTitle || !firstOfAuthors) continue;

        let spanning = `${lastOfTitle} ${firstOfAuthors}`;
        let found = (await export_entries({ q: `"${spanning}"` })).results.map((e) => e.pdb_id);

        assert.ok(!found.includes(row.id),
            `"${spanning}" is in no single field of ${row.id}, only across its title/author join`);
        checked++;
    }

    assert.ok(checked > 0, "no spanning phrase could be built, so nothing was proved");
});

test("a quoted phrase spanning two entity descriptions does not find the entry", async () => {
    let rows = (await query(`
        SELECT entry_id AS id, array_agg(DISTINCT pdbx_description ORDER BY pdbx_description) AS names
          FROM entity WHERE pdbx_description IS NOT NULL
         GROUP BY entry_id HAVING count(DISTINCT pdbx_description) > 1
         ORDER BY entry_id LIMIT 5`)).rows;
    assert.ok(rows.length > 0, "the seed needs an entry with two descriptions");

    let words = (t) => t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    let checked = 0;
    for (const { id, names } of rows) {
        let [a, b] = names;
        let last = words(a).pop(), first = words(b)[0];
        if (!last || !first) continue;
        let spanning = `${last} ${first}`;
        if (names.some((n) => words(n).join(" ").includes(spanning))) continue;

        let found = async (q) => (await export_entries({ q })).results.map((e) => e.pdb_id);
        assert.ok((await found(`"${first}"`)).includes(id), `"${first}" should find ${id}`);
        assert.ok(!(await found(`"${spanning}"`)).includes(id),
            `"${spanning}" is in no single description of ${id}, only across their join`);
        checked++;
    }
    assert.ok(checked > 0, "no spanning phrase could be built, so nothing was proved");
});

test("the seed has no entry with two authors to span", async () => {
    let multi = await query(`SELECT count(*) AS n FROM (SELECT entry_id FROM citation_author
                              GROUP BY entry_id HAVING count(DISTINCT name) > 1) b`);
    assert.equal(Number(multi.rows[0].n), 0,
        "the seed now has an entry with two authors: assert the spanning case");
});

test("a newline in the search cannot breach the separator", async () => {
    let rows = (await query(`
        SELECT d.id, (SELECT st.title FROM struct st WHERE st.entry_id = d.id) AS title,
               (SELECT string_agg(DISTINCT ca.name, ' ') FROM citation_author ca
                 WHERE ca.entry_id = d.id) AS authors
          FROM doc d WHERE (SELECT st.title FROM struct st WHERE st.entry_id = d.id) IS NOT NULL
           AND (SELECT count(*) FROM citation_author ca WHERE ca.entry_id = d.id) > 0
         ORDER BY d.id LIMIT 1`)).rows;

    let row = rows[0];
    let lastOfTitle = String(row.title).trim().split(/\s+/).pop();
    let firstOfAuthors = String(row.authors).trim().split(/\s+/)[0];

    let found = (await export_entries({ q: `"${lastOfTitle}\n${firstOfAuthors}"` }))
                    .results.map((e) => e.pdb_id);

    assert.ok(!found.includes(row.id),
        "a newline in the needle matched across the separator it is supposed to respect");
});

test("a residue code typed in the box finds those structures", async () => {
    for (const code of ["PSU", "H2U", "5MU"]) {
        let box = (await search_entries({ q: code })).total;
        let filter = (await search_entries({ nonstandard_residue: code })).total;

        assert.ok(box > 0, `the box found nothing for ${code}`);
        assert.ok(box >= filter,
                  `the box found ${box} for ${code}, its own filter finds ${filter}`);
    }
});

test("the seed carries residue codes but no chemical names", async () => {
    let named = await query(`SELECT count(*) AS n FROM chem_comp
                              WHERE mon_nstd_flag = 'n' AND name IS NOT NULL`);

    assert.equal(Number(named.rows[0].n), 0,
        "the seed now has chemical names: strengthen the residue test to use them");
});

test("only non-standard residues are in the document at all", async () => {
    let standard = await query(`SELECT count(*) AS n FROM chem_comp
                                 WHERE mon_nstd_flag = 'n' AND id IN ('DA','DC','DG','A','C','G','U')`);

    assert.equal(Number(standard.rows[0].n), 0,
                 "a standard base is registered as non-standard; the view would then carry it");

    let all = (await search_entries({})).total;
    assert.ok((await search_entries({ q: "PSU" })).total < all,
              "a residue search must still narrow the results");
});

test("any whole number is accepted, and capped", () => {
    for (const n of [1, 7, 20, 25, 37, 73, 100, MAX_PAGE_SIZE]) {
        assert.equal(page_size_from(String(n)), n);
    }

    for (const over of ["201", "5000", "2e3", String(MAX_PAGE_SIZE + 1)]) {
        assert.equal(page_size_from(over), MAX_PAGE_SIZE,
                     `${over} should be capped, not refused`);
    }

    for (const bad of ["0", "-20", "abc", "", null, undefined,
                       "50; DROP TABLE entry", "1e309", "NaN"]) {
        assert.equal(page_size_from(bad), DEFAULT_PAGE_SIZE,
                     `${bad} should fall back to the default`);
    }

    assert.equal(page_size_from("12.9"), 12);
});

test("whatever comes back is safe to write into a LIMIT", () => {
    for (const value of ["25", "5000", "abc", "'; DROP TABLE entry--", "12.9",
                         null, undefined, "-1", "1e309"]) {
        let size = page_size_from(value);

        assert.ok(Number.isInteger(size), `${value} gave a non-integer`);
        assert.ok(size >= 1 && size <= MAX_PAGE_SIZE, `${value} gave ${size}`);
        assert.match(String(size), /^[0-9]+$/, `${value} gave something non-numeric`);
    }
});

for (const size of [...PAGE_SIZE_SUGGESTIONS, 37]) {
    test(`a page of ${size} holds ${size} and divides the total by it`, async () => {
        let r = await search_entries({ per_page: String(size) });

        assert.equal(r.page_size, size);
        assert.equal(r.results.length, Math.min(size, r.total));
        assert.equal(r.pages, Math.ceil(r.total / size));
    });
}

test("walking every page at each size yields every entry once", async () => {
    for (const size of [20, 37, 100]) {
        let first = await search_entries({ per_page: String(size) });
        let seen = [];

        for (let page = 1; page <= first.pages; page++) {
            let r = await search_entries({ per_page: String(size), page: String(page) });
            r.results.forEach((e) => seen.push(e.pdb_id));
        }

        assert.equal(seen.length, first.total, `size ${size} returned the wrong count`);
        assert.equal(new Set(seen).size, first.total, `size ${size} repeated a row`);
    }
});

for (const sort of SORTS) {
    test(`sort ${sort.key} returns every entry exactly once`, async () => {
        let first = await search_entries({ sort: sort.key });
        let seen = [];

        for (let page = 1; page <= first.pages; page++) {
            let r = await search_entries({ sort: sort.key, page: String(page) });
            r.results.forEach((e) => seen.push(e.pdb_id));
        }

        assert.equal(seen.length, first.total);
        assert.equal(new Set(seen).size, first.total, "a row appeared twice");
    });
}

test("resolution sorts ascending, with the missing ones last", async () => {
    let r = await export_entries({ sort: "resolution_asc" });
    let got = r.results.map((e) => e.resolution);

    let present = got.filter((v) => v !== null);
    let sorted = [...present].sort((a, b) => a - b);

    assert.deepEqual(present, sorted);
    assert.deepEqual(got.slice(present.length), got.slice(present.length).map(() => null),
                     "a missing resolution is not a small one");
});

test("deposition date sorts newest first", async () => {
    let r = await search_entries({ sort: "deposition_desc" });
    let dates = r.results.map((e) => e.deposition_date);

    assert.deepEqual(dates, [...dates].sort().reverse());
});

test("an unknown sort falls back to the default instead of failing", async () => {
    let bad = await search_entries({ sort: "'; DROP TABLE entry--" });
    let def = await search_entries({ sort: DEFAULT_SORT.key });

    assert.deepEqual(bad.results.map((e) => e.pdb_id), def.results.map((e) => e.pdb_id));
    assert.equal(sort_by("nonsense").key, DEFAULT_SORT.key);
});

test("the page, the count and both exports read one address the same way", async () => {
    const asked = [{}, { q: "tRNA" }, { q: "DNA", not_polymer_type: "DNA" }, { entity_name: "rna", match: "excludes" },
                   { q: "DNA", sort: "resolution_asc" }, { source_organism: "coli", sort: "nonsense" }];
    for (const params of asked) {
        let said = JSON.stringify(params);
        let page = await search_entries({ ...params, per_page: String(MAX_PAGE_SIZE) });
        let file = await export_entries(params);
        let ids = file.results.map((r) => r.pdb_id);

        assert.ok(page.total > 0, `${said} should find something`);
        assert.equal(await count_entries(params), page.total, said);
        assert.equal(file.total, page.total, said);
        assert.equal((await export_molecules(params)).entries, page.total, said);
        assert.deepEqual(ids.slice(0, page.results.length), page.results.map((r) => r.pdb_id), `${said}: same order`);
    }
});

const REQUIRED_INDEXES = [
    "idx_entry_id_upper",
    "idx_entry_id_trgm",
    "idx_citation_author_name_trgm",
    "idx_entity_description_trgm",
    "idx_src_gen_organism_trgm",
    "idx_entity_poly_entry_type",
    "idx_poly_seq_entry_mon"
];

test("every index the search relies on is present", async () => {
    let r = await query("SELECT indexname FROM pg_indexes WHERE schemaname = 'public'");
    let present = new Set(r.rows.map((row) => row.indexname));

    for (const name of REQUIRED_INDEXES) {
        assert.ok(present.has(name),
            `${name} is missing, run: node --env-file-if-exists=.env db/migrate.mjs`);
    }
});

test("the id lookup CAN be served by an index, not only by a scan", async () => {
    let r = await transaction(async (q) => {
        await q("SET LOCAL enable_seqscan = off");
        return q("EXPLAIN SELECT e.id FROM entry e WHERE UPPER(e.id) = UPPER($1)", ["4tna"]);
    });

    let plan = r.rows.map((row) => row["QUERY PLAN"]).join(" ");

    assert.match(plan, /idx_entry_id_upper/,
        `find_entry would scan every row. Plan was: ${plan}`);
});

test("the stored residue list agrees with the residues", async () => {
    let r = await query(`
        SELECT count(*) AS wrong FROM entry e JOIN doc d ON d.id = e.id
        WHERE d.residue_codes IS DISTINCT FROM (
            SELECT string_agg(DISTINCT cc.id, ', ' ORDER BY cc.id)
            FROM entity_poly_seq eps
            JOIN entity_poly ep ON ep.entry_id = eps.entry_id AND ep.entity_id = eps.entity_id
            JOIN chem_comp cc ON cc.id = eps.mon_id
            WHERE eps.entry_id = e.id AND cc.mon_nstd_flag = 'n'
              AND ep.type ILIKE '%nucleotide%'
        )
    `);

    assert.equal(Number(r.rows[0].wrong), 0,
        "doc.residue_codes is stale, run REFRESH MATERIALIZED VIEW doc");
});

test("the search document's organisms agree with all three source tables", async () => {
    let r = await query(`
        WITH s AS (
            SELECT entry_id, pdbx_gene_src_scientific_name AS organism, 'gen' AS kind FROM entity_src_gen
            UNION ALL SELECT entry_id, pdbx_organism_scientific, 'nat' FROM entity_src_nat
            UNION ALL SELECT entry_id, organism_scientific, 'syn' FROM pdbx_entity_src_syn)
        SELECT (SELECT count(DISTINCT kind) FROM s) AS kinds,
               (SELECT count(*) FROM doc d
                 WHERE d.organisms IS DISTINCT FROM (
                       SELECT string_agg(DISTINCT s.organism, E'\n') FROM s WHERE s.entry_id = d.id)) AS wrong
    `);

    assert.equal(Number(r.rows[0].kinds), 3, "the seed should hold every source kind");
    assert.equal(Number(r.rows[0].wrong), 0,
        "doc.organisms is stale, run REFRESH MATERIALIZED VIEW doc");
});

test("the stored monomer flag still agrees with the residues", async () => {
    let r = await query(`
        SELECT count(*) AS wrong FROM entry e
        WHERE e.has_nonstandard_residue IS DISTINCT FROM EXISTS (
            SELECT 1 FROM entity_poly_seq eps
            JOIN entity_poly ep ON ep.entry_id = eps.entry_id AND ep.entity_id = eps.entity_id
            JOIN chem_comp cc ON cc.id = eps.mon_id
            WHERE eps.entry_id = e.id AND cc.mon_nstd_flag = 'n'
              AND ep.type ILIKE '%nucleotide%'
        )
    `);

    assert.equal(Number(r.rows[0].wrong), 0,
        "has_nonstandard_residue has drifted, re-run db/migrations/010 to recompute");
});

test("the stored analog families still agree with the residues", async () => {
    let r = await query(`SELECT count(*) AS wrong FROM entry e
                         WHERE e.analog_families IS DISTINCT FROM analog_families_of(e.id)`);
    assert.equal(Number(r.rows[0].wrong), 0,
        "analog_families has drifted, run: UPDATE entry SET analog_families = analog_families_of(id)");
});

test("the stored atom counts still agree with the atoms", async () => {
    let r = await query(`SELECT count(*) AS wrong FROM entry e WHERE e.atom_count IS DISTINCT FROM atom_count_of(e.id)`);
    assert.equal(Number(r.rows[0].wrong), 0,
        "atom_count has drifted, run: UPDATE entry SET atom_count = atom_count_of(id)");
});

test("the stored chain numbers still agree with the residues and steps", async () => {
    let r = await query(`SELECT count(*) AS wrong FROM chain_numbers s FULL JOIN chain_numbers_calc c USING (entry_id, asym_id)
                          WHERE (s.entity_id, s.auth, s.seen, s.length, s.confal) IS DISTINCT FROM (c.entity_id, c.auth, c.seen, c.length, c.confal)`);
    assert.equal(Number(r.rows[0].wrong), 0,
        "chain_numbers has drifted, run: TRUNCATE chain_numbers; INSERT INTO chain_numbers SELECT * FROM chain_numbers_calc");
});

// The seed stands for a finished load: an entry missing from loaded_entries is partial,
// and the loaders and db/after_load_checks.sql treat it so.
test("every seeded entry is recorded as fully loaded", async () => {
    let r = await query(`SELECT count(*) AS partial FROM entry WHERE id NOT IN (SELECT entry_id FROM loaded_entries)`);
    assert.equal(Number(r.rows[0].partial), 0, "run db/seed.sql again");
});

// Each page reads one entry's rows. An index that starts with another column (a step number,
// a chain) makes that a lookup per row, scattered over the whole table: on the full archive
// one ribosome's steps took 5,519 random disk reads, 28 s (18.23).
const ENTRY_FIRST_INDEXES = [
    ["ndb_struct_ntc_step_summary", "entry_id, step_id"],
    ["ndb_struct_ntc_step", "entry_id, label_asym_id_1"],
    ["pdbx_poly_seq_scheme", "entry_id, entity_id"]
];

test("the tables a page joins by entry have an index that starts with the entry (18.23)", async () => {
    let r = await query("SELECT tablename, indexdef FROM pg_indexes WHERE schemaname = 'public'");
    for (const [table, columns] of ENTRY_FIRST_INDEXES) {
        assert.ok(r.rows.some((x) => x.tablename === table && x.indexdef.includes(`btree (${columns})`)),
            `${table} has no index on (${columns}), run: node --env-file-if-exists=.env db/migrate.mjs`);
    }
});

test("a PNA strand filed as DNA is an analog, and the entry is still found as DNA", async () => {
    const ROLLBACK = new Error("rollback");
    let found;
    await transaction(async (q) => {
        // The seed has no DNA, so one single-chain entry is filed as DNA here, as 1PNN's PNA strand is.
        let { entry_id, entity_id } = (await q(`SELECT ep.entry_id, ep.entity_id FROM entity_poly ep
                                                 WHERE NOT EXISTS (SELECT 1 FROM entity_poly p2
                                                                   WHERE p2.entry_id = ep.entry_id AND p2.entity_id <> ep.entity_id)
                                                   AND NOT EXISTS (SELECT 1 FROM entity_poly_seq s JOIN analog_residue a ON a.comp_id = s.mon_id
                                                                   WHERE s.entry_id = ep.entry_id)
                                                 ORDER BY 1 LIMIT 1`)).rows[0];
        await q(`UPDATE entity_poly SET type = 'polydeoxyribonucleotide' WHERE entry_id = $1`, [entry_id]);
        await q(`INSERT INTO chem_comp (id, type) VALUES ('TPN', 'peptide-like') ON CONFLICT DO NOTHING`);
        await q(`INSERT INTO entity_poly_seq (entity_id, entry_id, num, mon_id) VALUES ($1, $2, 999, 'TPN')`, [entity_id, entry_id]);
        await q(`UPDATE entry SET analog_families = analog_families_of(id) WHERE id = $1`, [entry_id]);
        let ids = async (params) => {
            let { where, values } = build_where(params);
            return (await q(`SELECT e.id FROM entry e WHERE ${where}`, values)).rows.map((r) => r.id);
        };
        found = { entry_id, pna: await ids({ analog: "PNA" }), dna: await ids({ polymer_type: "DNA", analog: "PNA" }),
                  not: await ids({ not_analog: "PNA" }) };
        throw ROLLBACK;
    }).catch((err) => { if (err !== ROLLBACK) throw err; });
    assert.deepEqual(found.pna, [found.entry_id]);
    assert.deepEqual(found.dna, [found.entry_id], "a DNA search still finds the analog bound to DNA");
    assert.ok(!found.not.includes(found.entry_id));
});

test("an entry made by two methods is found under each and listed once, with both", async () => {
    const ROLLBACK = new Error("rollback");
    let found;
    await transaction(async (q) => {
        // As 1OLN (NMR, then a theoretical model), which the seed does not hold.
        let id = (await q(`SELECT entry_id FROM exptl WHERE method = 'X-RAY DIFFRACTION' ORDER BY 1 LIMIT 1`)).rows[0].entry_id;
        await q(`INSERT INTO exptl (entry_id, method, ordinal) VALUES ($1, 'NEUTRON DIFFRACTION', 2)`, [id]);
        let ids = async (params) => {
            let { where, values } = build_where(params);
            return (await q(`SELECT e.id ${ENTRY_JOINS} WHERE ${where}`, values)).rows.map((r) => r.id);
        };
        found = { id,
                  xray: await ids({ experimental_method: "X-RAY DIFFRACTION" }),
                  neutron: await ids({ experimental_method: "NEUTRON DIFFRACTION" }),
                  all: await ids({}),
                  entries: Number((await q("SELECT count(*) FROM entry")).rows[0].count),
                  shown: (await q(`SELECT ex.method ${ENTRY_JOINS} WHERE e.id = $1`, [id])).rows };
        throw ROLLBACK;
    }).catch((err) => { if (err !== ROLLBACK) throw err; });
    assert.ok(found.xray.includes(found.id));
    assert.deepEqual(found.neutron, [found.id]);
    assert.equal(found.all.length, found.entries, "one row per entry, however many methods");
    assert.deepEqual(found.shown, [{ method: "X-RAY DIFFRACTION, NEUTRON DIFFRACTION" }], "in the file's order");
});

test("spaces around a search do not change it, and runs of them count as one", () => {
    let plain = build_where({ q: "ribosome", author_name: "Sponer, J" });
    assert.deepEqual(build_where({ q: "  ribosome ", author_name: " Sponer,   J " }), plain);
});

test("a box holding only spaces is an empty box", () => {
    assert.deepEqual(build_where({ q: "   ", entry_id: " " }), build_where({}));
});

test("accents are folded, so Müller, Šponer and Černý find the ASCII names", () => {
    assert.deepEqual(build_where({ author_name: "Müller" }), build_where({ author_name: "Muller" }));
    assert.deepEqual(build_where({ q: "Šponer Černý" }), build_where({ q: "Sponer Cerny" }));
    assert.deepEqual(build_where({ q: "Øster Straße Łódź" }), build_where({ q: "Oster Strasse Lodz" }));
});

test("a Greek letter is spelled out, as the chemical names in the data are", () => {
    assert.deepEqual(build_where({ ligand: "α-amanitin" }), build_where({ ligand: "alpha-amanitin" }));
});

test("a NUL byte is dropped instead of breaking the query", async () => {
    assert.deepEqual(build_where({ q: "ribo\u0000some" }), build_where({ q: "ribosome" }));
    assert.equal((await find_entry("4TNA\u0000")).pdb_id, "4TNA");
    await search_entries({ q: "\u0000", author_name: "\u0000" });
});

const ids_for = async (params) => (await export_entries(params)).results.map((e) => e.pdb_id).sort();

test("every word must match, in any order", async () => {
    let one = await ids_for({ q: "yeast transfer" });
    assert.ok(one.length >= 4, one.join());
    assert.deepEqual(await ids_for({ q: "transfer yeast" }), one);
    assert.deepEqual(await ids_for({ q: "transfer   YEAST" }), one);
});

test("quotes ask for the exact phrase", async () => {
    assert.deepEqual(await ids_for({ q: "\"transfer yeast\"" }), []);
    assert.ok((await ids_for({ q: "\"yeast phenylalanine\"" })).length > 0);
    assert.deepEqual(await ids_for({ q: "\"\"" }), await ids_for({}));
});

test("a plural finds the singular", async () => {
    let dodecamer = await ids_for({ q: "dodecamer" });
    assert.ok(dodecamer.length > 0);
    assert.deepEqual(await ids_for({ q: "dodecamers" }), dodecamer);
    assert.deepEqual(await ids_for({ q: "ribosomes" }), await ids_for({ q: "ribosome" }));
});

test("a word with digits is never trimmed as a plural", async () => {
    assert.deepEqual(await ids_for({ q: "1DNS" }), ["1DNS"]);
});

test("a lone letter joins the next word, so Z DNA finds Z-DNA", async () => {
    let zdna = await ids_for({ q: "Z-DNA" });
    assert.ok(zdna.length > 0);
    assert.deepEqual(await ids_for({ q: "z dna" }), zdna);
    assert.deepEqual(await ids_for({ q: "zdna" }), zdna);
});

test("a lone letter with a dot joins the next word too", async () => {
    let plain = await ids_for({ q: "E coli" });
    assert.ok(plain.length > 0);
    assert.deepEqual(await ids_for({ q: "E. coli" }), plain);
    assert.deepEqual(search_units("E. coli"), [["E coli", "Ecoli", "E-coli", "coli E"]]);
    assert.deepEqual(await ids_for({ q: "e.coli" }), plain);
});

const FIELDS = ["id", "title", "entities", "authors", "organisms", "residues"];

async function holding(phrase) {
    let words = phrase.split(/[\s-]+/).filter(Boolean)
        .map((w) => w.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"));
    let re = new RegExp(`(^|[^a-z0-9])${words.join("[ \\t-]+")}([^a-z0-9]|$)`, "i");
    let rows = (await query(`SELECT ${FIELDS.join(", ")} FROM doc`)).rows;
    return rows.filter((r) => FIELDS.some((f) => String(r[f] ?? "").split("\n").some((line) => re.test(line))))
               .map((r) => r.id).sort();
}

for (const phrase of ["TAR", "Z DNA", "tRNA", "RNA", "DNA", "PSU", "HIV", "transfer RNA", "Westhof, E.", "tRNA-Phe"]) {
    test(`"${phrase}" in quotes finds exactly the entries holding it as whole words`, async () => {
        assert.deepEqual(await ids_for({ q: `"${phrase}"` }), await holding(phrase));
    });
}

test("a quoted phrase never runs from one line of a field into the next", async () => {
    let row = (await query(`SELECT id, residues FROM doc
                             WHERE residues LIKE '%' || chr(10) || '%' ORDER BY id LIMIT 1`)).rows[0];
    assert.ok(row, "the seed needs an entry with two residues");
    let [one, two] = row.residues.split("\n").map((line) => line.trim());
    let phrase = `${one.split(" ").at(-1)} ${two.split(" ")[0]}`;
    assert.ok(!(await holding(phrase)).includes(row.id), `the seed itself holds "${phrase}" in ${row.id}`);
    assert.ok(!(await ids_for({ q: `"${phrase}"` })).includes(row.id), `"${phrase}" ran across two lines of ${row.id}`);
});

test("a quoted word is not found inside a longer one", async () => {
    let loose = await ids_for({ q: "TAR" });
    let exact = await ids_for({ q: "\"TAR\"" });
    assert.ok(loose.length > exact.length, `TAR loose ${loose.length}, quoted ${exact.length}`);
    assert.ok(exact.every((id) => loose.includes(id)), "quoted is a narrowing of loose");
});

test("in quotes a space and a hyphen are the same, and plurals are not folded", async () => {
    let zdna = await ids_for({ q: "\"Z-DNA\"" });
    assert.ok(zdna.length > 0);
    assert.deepEqual(await ids_for({ q: "\"Z DNA\"" }), zdna);
    assert.deepEqual(await ids_for({ q: "\"tRNAs\"" }), await holding("tRNAs"));
});

test("curly quotes and a quote left open read as an exact phrase", async () => {
    let straight = await ids_for({ q: "\"Z DNA\"" });
    assert.deepEqual(await ids_for({ q: "“Z DNA”" }), straight);
    assert.deepEqual(await ids_for({ q: "«Z DNA»" }), straight);
    assert.deepEqual(await ids_for({ q: "\"Z DNA" }), straight);
    assert.ok(is_exact(search_units(clean_text("“Z DNA”"))[0]));
    assert.ok(is_exact(search_units("\"Z DNA")[0]));
    assert.ok(!is_exact(search_units("Z DNA")[0]));
});

test("a quoted phrase and a loose word work together", async () => {
    let both = await ids_for({ q: "\"Z DNA\" crystal" });
    let phrase = await ids_for({ q: "\"Z DNA\"" });
    let word = await ids_for({ q: "crystal" });
    assert.deepEqual(both, phrase.filter((id) => word.includes(id)));
});

test("contains and excludes add up to the whole table with a quoted phrase", async () => {
    let all = (await ids_for({})).length;
    for (const q of ["\"TAR\"", "\"Z DNA\" crystal", "\"Eric Westhof\"", "\"Escherichia coli\""]) {
        let yes = (await ids_for({ q })).length;
        let no = (await ids_for({ q, match: "excludes" })).length;
        assert.equal(yes + no, all, q);
    }
});

test("a phrase with only punctuation, or regex characters, finds nothing and does not fail", async () => {
    assert.deepEqual(await ids_for({ q: "\"-\"" }), []);
    assert.deepEqual(await ids_for({ q: "\"a+b(c\"" }), []);
    assert.deepEqual(await ids_for({ q: "\"[.*\"" }), []);
});

test("a name typed in full finds the author stored with initials", async () => {
    let stored = await ids_for({ q: "\"Westhof, E.\"" });
    assert.ok(stored.length > 0);
    assert.deepEqual(await ids_for({ q: "Eric Westhof" }), stored);
    assert.deepEqual(await ids_for({ q: "\"Eric Westhof\"" }), stored);
    assert.deepEqual(await ids_for({ q: "E. Westhof" }), stored);
    assert.deepEqual((await search_entries({ q: "Eric Westhof" })).stored_as, ["Westhof, E."]);
    assert.deepEqual(await ids_for({ q: "\"Fred Westhof\"" }), []);
});

test("a name is read as the PDB writes it", () => {
    assert.equal(author_form("Helen M. Berman").shown, "Berman, H.M.");
    assert.equal(author_form("Helen Berman").shown, "Berman, H.");
    assert.equal(author_form("J. Sponer").shown, "Sponer, J.");
    assert.equal(author_form("crystal structure of tRNA"), null, "four words is not a name");
    assert.equal(author_form("Sponer J."), null, "an initial last is not a family name");
    assert.equal(author_form("HIV-1 TAR"), null, "a digit is not in a name");
});

test("the reply says how the box was read", async () => {
    let loose = await search_entries({ q: "Z DNA crystal" });
    assert.equal(loose.exact, false);
    assert.equal(loose.phrase, "\"Z DNA crystal\"");
    assert.deepEqual(loose.stored_as, [], "no author is DNA, Z.");

    let exact = await search_entries({ q: "\"Z DNA\"" });
    assert.equal(exact.exact, true);
    assert.equal(exact.phrase, null);
    assert.equal((await search_entries({ q: "tRNA" })).phrase, null, "one word needs no offer");
});

test("a quoted species name also matches by taxon, and nothing else does", async () => {
    let ecoli = taxa_exactly_named("Escherichia coli");
    assert.ok(ecoli.includes(562) && ecoli.includes(866768), "the species and its strains");
    for (const text of ["coli", "mouse", "HIV", "yeast", "E coli"]) {
        assert.deepEqual(taxa_exactly_named(text), [], text);
    }
    let text_only = await holding("Escherichia coli");
    let quoted = await ids_for({ q: "\"Escherichia coli\"" });
    assert.ok(text_only.every((id) => quoted.includes(id)), "every written match is kept");
});

test("a misspelt organism with the right NCBI id is found by the quoted name", async () => {
    const ROLLBACK = new Error("rollback");
    let found;
    await transaction(async (q) => {
        let entry = (await q(`SELECT d.id, en.id AS entity_id FROM doc d JOIN entity en ON en.entry_id = d.id
                               WHERE coalesce(d.organisms, '') !~* 'coli' ORDER BY d.id LIMIT 1`)).rows[0];
        await q(`INSERT INTO pdbx_entity_src_syn (entry_id, entity_id, pdbx_src_id, organism_scientific, ncbi_taxonomy_id)
                 VALUES ($1, $2, '99', 'Escherichiacoli BL21', 562)`, [entry.id, entry.entity_id]);
        let { where, values } = build_where({ q: "\"Escherichia coli\"" });
        found = { id: entry.id, rows: (await q(`SELECT e.id FROM entry e WHERE ${where}`, values)).rows.map((r) => r.id) };
        throw ROLLBACK;
    }).catch((err) => { if (err !== ROLLBACK) throw err; });
    assert.ok(found.rows.includes(found.id), `${found.id} was not found by its NCBI id`);
});

test("contains and excludes still add up to the whole table with several words", async () => {
    let all = (await ids_for({})).length;
    let yes = (await ids_for({ q: "yeast transfer" })).length;
    let no = (await ids_for({ q: "yeast transfer", match: "excludes" })).length;
    assert.equal(yes + no, all);
});

test("a pasted paragraph neither fails nor builds a giant query", async () => {
    let words = Array.from({ length: 300 }, (_, i) => `word${i}`).join(" ");
    let { values } = build_where({ q: words });
    assert.ok(values.length < 100, values.length);
    assert.deepEqual(await ids_for({ q: words }), []);
});

test("a search with no sort chosen lists entries A to Z by ID; old sort=best links do too (10.15)", async () => {
    let plain = (await export_entries({ q: "dna" })).results.map((e) => e.pdb_id);
    assert.ok(plain.length > 1);
    assert.deepEqual(plain, [...plain].sort());
    assert.deepEqual((await export_entries({ q: "dna", sort: "best" })).results.map((e) => e.pdb_id), plain);
});

test("a chosen sort still wins on a search", async () => {
    let ordered = (await export_entries({ q: "dna", sort: "id_desc" })).results.map((e) => e.pdb_id);
    assert.deepEqual(ordered, [...ordered].sort().reverse());
});

test("the author box takes the words of one name in any order", async () => {
    let stored = await ids_for({ author_name: "Westhof, E." });
    assert.ok(stored.length > 0);
    assert.deepEqual(await ids_for({ author_name: "E. Westhof" }), stored);
    assert.deepEqual(await ids_for({ author_name: "Westhof E" }), stored);
    assert.deepEqual(await ids_for({ author_name: "westhof" }), stored);
});

test("the words must all be in one author's name, not spread across two", async () => {
    assert.deepEqual(await ids_for({ author_name: "Z. Westhof" }), []);
});

test("the search box finds an author written initial first", async () => {
    let by_name = await ids_for({ q: "Westhof" });
    assert.ok(by_name.length > 0);
    assert.deepEqual(await ids_for({ q: "E. Westhof" }), by_name);
    assert.deepEqual(await ids_for({ q: "E Westhof" }), by_name);
});

test("the residue box answers as reading every residue would, for every code", async () => {
    let codes = (await query(`SELECT DISTINCT cc.id FROM chem_comp cc WHERE cc.mon_nstd_flag = 'n'`))
        .rows.map((r) => r.id);
    assert.ok(codes.length > 0);
    for (const code of [...codes, "pseudouridine", "methyl"]) {
        let scanned = (await query(
            `SELECT DISTINCT eps.entry_id AS id FROM entity_poly_seq eps
               JOIN entity_poly ep ON ep.entry_id = eps.entry_id AND ep.entity_id = eps.entity_id
               JOIN chem_comp cc ON cc.id = eps.mon_id
              WHERE ep.type ILIKE '%nucleotide%' AND cc.mon_nstd_flag = 'n'
                AND (cc.id ILIKE $1 OR cc.name ILIKE $1) ORDER BY 1`, [`%${code}%`])).rows.map((r) => r.id);
        assert.deepEqual(await ids_for({ nonstandard_residue: code }), scanned, code);
    }
});

test("an NtC value too long to be a class finds nothing, and Excludes everything", async () => {
    let all = (await ids_for({})).length;
    assert.deepEqual(await ids_for({ assigned_ntc: "x".repeat(5000) }), []);
    assert.equal((await ids_for({ assigned_ntc: "x".repeat(5000), match: "excludes" })).length, all);
});

test("a resolution range finds exactly the entries the card puts inside it", async () => {
    let shown = (await query(`SELECT e.id, ${RESOLUTION_SQL} AS r FROM entry e`)).rows;
    let ids = async (params) => (await export_entries(params)).results.map((e) => e.pdb_id).sort();
    let held = shown.filter((x) => x.r !== null).map((x) => x.r).sort((a, b) => a - b);
    assert.ok(held.length > 2, "the seed holds entries with a resolution");

    let lo = held[Math.floor(held.length / 4)], hi = held[Math.floor(held.length * 3 / 4)];
    for (const [params, keep] of [
        [{ resolution_min: String(lo), resolution_max: String(hi) }, (r) => r >= lo && r <= hi],
        [{ resolution_min: String(lo) },                             (r) => r >= lo],
        [{ resolution_max: String(hi) },                             (r) => r <= hi]
    ]) {
        let want = shown.filter((x) => x.r !== null && keep(x.r)).map((x) => x.id).sort();
        assert.deepEqual(await ids(params), want, JSON.stringify(params));
    }
});

test("X-ray and EM resolution each filter only their own method's entries (10.14)", async () => {
    let rows = (await query(`SELECT e.id, ${RESOLUTION_SQL} AS r,
        EXISTS (SELECT 1 FROM exptl x WHERE x.entry_id = e.id AND x.method = 'X-RAY DIFFRACTION') AS xray,
        EXISTS (SELECT 1 FROM exptl x WHERE x.entry_id = e.id AND x.method = 'ELECTRON MICROSCOPY') AS em
        FROM entry e`)).rows;
    let middle = (of) => { let r = rows.filter((x) => x[of] && x.r !== null).map((x) => x.r).sort((a, b) => a - b);
                           return r[Math.floor(r.length / 2)]; };
    let x_cut = middle("xray"), em_cut = middle("em");
    assert.ok(x_cut !== undefined && em_cut !== undefined, "the seed holds X-ray and EM entries with a resolution");

    let ids = async (params) => (await export_entries(params)).results.map((e) => e.pdb_id).sort();
    let both = { experimental_method: "X-RAY DIFFRACTION,ELECTRON MICROSCOPY" };
    let within = (cut) => (x) => x.r !== null && x.r <= cut;
    for (const [params, keep] of [
        [{ xray_resolution_max: String(x_cut) },  (x) => !x.xray || within(x_cut)(x)],
        [{ em_resolution_max: String(em_cut) },   (x) => !x.em || within(em_cut)(x)],
        [{ xray_resolution_max: String(x_cut), em_resolution_max: String(em_cut) },
         (x) => (!x.xray || within(x_cut)(x)) && (!x.em || within(em_cut)(x))],
        [{ em_resolution_min: String(em_cut) },   (x) => !x.em || (x.r !== null && x.r >= em_cut)]
    ]) {
        let want = rows.filter((x) => (x.xray || x.em) && keep(x)).map((x) => x.id).sort();
        assert.deepEqual(await ids({ ...both, ...params }), want, JSON.stringify(params));
    }
    // So one search can ask for good X-ray and good EM at once, each by its own scale.
    let x_only = await ids({ experimental_method: "X-RAY DIFFRACTION", resolution_max: String(x_cut) });
    let em_only = await ids({ experimental_method: "ELECTRON MICROSCOPY", resolution_max: String(em_cut) });
    let combined = await ids({ ...both, xray_resolution_max: String(x_cut), em_resolution_max: String(em_cut) });
    assert.deepEqual(combined, [...new Set([...x_only, ...em_only])].sort());
});

test("every entry shows the resolution entries.json gives it", async () => {
    let got = new Map((await query(`SELECT e.id, ${RESOLUTION_SQL} AS r FROM entry e`)).rows
                      .map((x) => [x.id, x.r]));
    assert.equal(got.size, entries.length);
    for (const e of entries) {
        let r = got.get(e.pdb_id);
        if (e.resolution === null) assert.equal(r, null, e.pdb_id);
        else assert.ok(Math.abs(r - e.resolution) < 1e-6, `${e.pdb_id}: ${r} vs ${e.resolution}`);
    }
    assert.ok(entries.some((e) => e.method === "ELECTRON MICROSCOPY" && e.resolution !== null));
});

test("a resolution range never lets in an entry with no resolution", async () => {
    let none = (await query(`SELECT e.id FROM entry e WHERE ${RESOLUTION_SQL} IS NULL`)).rows.map((x) => x.id);
    let found = (await export_entries({ resolution_min: "0", resolution_max: "1000" })).results.map((e) => e.pdb_id);
    assert.ok(none.length > 0);
    assert.ok(none.every((id) => !found.includes(id)));
});

test("every suggested non-standard residue finds as many entries as it says", async () => {
    let rows = await nonstandard_suggestions();
    assert.ok(rows.length > 0);
    for (const r of rows) {
        let total = (await search_entries({ nonstandard_residue: r.code })).total;
        assert.equal(total, r.entries, `${r.code}: suggestion says ${r.entries}, filter finds ${total}`);
    }
    assert.equal((await search_entries({ nonstandard_residue: rows[0].code.slice(0, -1) })).total, 0,
                 "part of a code finds nothing");
});

test("a typed common name searches its taxon alone; a scientific name keeps the text match", () => {
    let human = build_where({ source_organism: "human" });
    assert.ok(human.values.includes(null), "the text branch is switched off");
    assert.ok(human.values.some((v) => Array.isArray(v) && v.includes(9606)));
    let sci = build_where({ source_organism: "Homo sapiens" });
    assert.ok(sci.values.includes("%Homo sapiens%"));
});

test("every suggested ligand finds as many entries as it says", async () => {
    for (const r of await ligand_suggestions()) {
        let total = (await search_entries({ ligand: r.code })).total;
        assert.equal(total, r.entries, `${r.code}: suggestion says ${r.entries}, filter finds ${total}`);
    }
});

test("a sequence piece becomes a pattern that takes U for T and IUPAC codes", () => {
    assert.equal(sequence_pattern("ggatcc"), sequence_pattern("GGAUCC"));
    assert.equal(sequence_pattern("GGA UCC"), sequence_pattern("GGAUCC"));
    assert.equal(sequence_pattern("GNRA"), "G\\s*[A-Z]\\s*[AG]\\s*A");
    assert.equal(sequence_pattern("GAA"), null, "fewer than 4 letters matches nearly everything");
    assert.equal(sequence_pattern("GGXCC"), null, "X is not a nucleotide code");
    assert.equal(sequence_pattern("GG.*CC"), null, "regex text never reaches the SQL");
});

test("NA sequence finds a piece across a line break, reading T as U", async () => {
    const ROLLBACK = new Error("rollback");
    let found;
    await transaction(async (q) => {
        // The seed has no sequences, so one RNA chain gets one here, wrapped as mmCIF wraps it.
        let { entry_id } = (await q(`SELECT entry_id FROM entity_poly WHERE type = 'polyribonucleotide' ORDER BY 1 LIMIT 1`)).rows[0];
        await q(`UPDATE entity_poly SET pdbx_seq_one_letter_code_can = $2 WHERE entry_id = $1`, [entry_id, "GCGGAT\nTTAGCTCAG"]);
        let ids = async (params) => {
            let { where, values } = build_where(params);
            return (await q(`SELECT e.id FROM entry e WHERE ${where}`, values)).rows.map((r) => r.id);
        };
        found = { entry_id, u: await ids({ na_sequence: "GAUUUAG" }), codes: await ids({ na_sequence: "RGCY" }),
                  none: await ids({ na_sequence: "CCCCCC" }), bad: await ids({ na_sequence: "GAA" }) };
        throw ROLLBACK;
    }).catch((err) => { if (err !== ROLLBACK) throw err; });
    assert.deepEqual(found.u, [found.entry_id]);
    assert.deepEqual(found.codes, [found.entry_id], "RGCY is AGCT here");
    assert.deepEqual(found.none, []);
    assert.deepEqual(found.bad, [], "a piece too short finds nothing, not everything");
});

test("find_hits finds every start, overlapping ones too", async () => {
    const { find_hits } = await import("./seq_match.js");
    assert.deepEqual(find_hits("GAGAGA", sequence_pattern("GAGA")), [{ at: 0, length: 4 }, { at: 2, length: 4 }]);
    assert.deepEqual(find_hits("CCCC", sequence_pattern("GAGA")), []);
});

test("a sequence search tells each result where it matched, in residue numbers", async () => {
    const ROLLBACK = new Error("rollback");
    let found;
    await transaction(async (q) => {
        // The seed has no sequences or chains, so one RNA entity gets both here: chain R, numbered from 10.
        let { entry_id, entity_id } = (await q(`SELECT entry_id, entity_id FROM entity_poly
                                                 WHERE type = 'polyribonucleotide' ORDER BY 1, 2 LIMIT 1`)).rows[0];
        await q(`UPDATE entity_poly SET pdbx_seq_one_letter_code_can = 'GCGGAT\nTTAGCTCAG' WHERE entry_id = $1 AND entity_id = $2`, [entry_id, entity_id]);
        await q(`INSERT INTO struct_asym (id, entry_id, entity_id) VALUES ('Q', $1, $2)`, [entry_id, entity_id]);
        await q(`INSERT INTO pdbx_poly_seq_scheme (asym_id, entry_id, entity_id, seq_id, pdb_strand_id, auth_seq_num)
                 SELECT 'Q', $1, $2, i, 'R', (i + 9)::text FROM generate_series(1, 15) i`, [entry_id, entity_id]);
        const { sequence_matches } = await import("./seq_match.js");
        found = { entry_id, m: (await sequence_matches([entry_id], "gauuuag", (t, v) => q(t, v)))[entry_id] };
        throw ROLLBACK;
    }).catch((err) => { if (err !== ROLLBACK) throw err; });
    let h = found.m.hits[0];
    assert.equal(h.hit, "GATTTAG");
    assert.equal(h.at, 4);
    assert.equal(h.length, 7);
    assert.equal(h.before, "GCG");
    assert.equal(h.after, "CTC…");
    assert.deepEqual([h.chains, h.asym, h.from, h.to], [["R"], "Q", "13", "19"]);
});

test("box text of only A, C, G, U and T is a sequence too; IUPAC words stay words", () => {
    assert.ok(plain_sequence("gaatc"));
    assert.ok(plain_sequence("GGA UCC"));
    assert.ok(!plain_sequence("GAA"), "too short");
    assert.ok(!plain_sequence("BAND"), "IUPAC letters but a word");
    assert.ok(!plain_sequence("4TNA"));
});

test("the box searches a plain sequence as a sequence, and as text", () => {
    let built = build_where({ q: "gaatc" });
    assert.match(built.where, /pdbx_seq_one_letter_code_can ~/);
    assert.ok(built.values.includes(sequence_pattern("gaatc")));
    assert.doesNotMatch(build_where({ q: "tna" }).where, /pdbx_seq_one_letter_code_can/);
});

test("id_list: two or more PDB IDs, any separators, upper case, once each", async () => {
    const { id_list } = await import("./filters.js");
    assert.deepStrictEqual(id_list("10rr, 10WP\n11fs;10RR"), ["10RR", "10WP", "11FS"]);
    assert.strictEqual(id_list("10RR"), null);
    assert.strictEqual(id_list("10RR tRNA"), null);
});

test("a pasted list in the box or in Entry ID finds exactly those entries and names the missing", async () => {
    for (const params of [{ q: "10rr 10WP 9ZZZ" }, { entry_id: "10RR,10wp,9ZZZ" }]) {
        const r = await search_entries(params);
        assert.deepStrictEqual(r.results.map((x) => x.pdb_id).sort(), ["10RR", "10WP"]);
        assert.strictEqual(r.total, 2);
        assert.deepStrictEqual(r.not_found, ["9ZZZ"]);
    }
    const one = await search_entries({ q: "10RR" });
    assert.strictEqual(one.not_found, undefined);
});

test("exports say when the list was cut at the limit (19.6)", async () => {
    const { export_molecules, export_ligands } = await import("./search.js");
    const { query } = await import("./db.js");
    let all = await export_entries({});
    assert.equal(all.truncated, false);
    assert.equal(all.limit, 5000);
    let cut = await export_entries({}, query, 2);
    assert.equal(cut.results.length, 2);
    assert.equal(cut.truncated, true);
    assert.equal(cut.limit, 2);
    assert.ok(cut.total > 2);
    for (const run of [export_molecules, export_ligands]) {
        let r = await run({}, query, 2);
        assert.equal(r.entries, 2, run.name);
        assert.equal(r.truncated, true, run.name);
        assert.equal(r.limit, 2, run.name);
        assert.equal((await run({}, query)).truncated, false, run.name);
    }
});

test("excluded words leave out entries with any of them, and the rest of the search stays (19.21)", async () => {
    const all = await ids_for({ q: "rna" });
    const both = new Set(await ids_for({ q: "rna ribosome" }));
    assert.deepEqual(await ids_for({ q: "rna", not_q: "ribosome" }), all.filter((id) => !both.has(id)));

    const either = new Set([...await ids_for({ q: "ribosome" }), ...await ids_for({ q: "dna" })]);
    const everything = await ids_for({});
    assert.deepEqual(await ids_for({ not_q: "ribosome dna" }), everything.filter((id) => !either.has(id)));
});
