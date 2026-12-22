import { ntc_suggestions } from "./public/cana.js";
import { PAGES, UNWRITTEN } from "./public/pages.js";
import express from "express";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { search_entries, export_entries, export_molecules, export_ligands, export_dot_brackets, find_entry, entry_ref, query_problem,
         count_entries, entry_citation, warm_references, entry_contents, entry_base_pairs, entry_pair_models, entry_sequence_tracks,
         entry_residues, ligand_suggestions, nonstandard_suggestions, name_suggestions, organism_suggestions, pill_counts, database_stats, browse_counts,
         same_sequence, same_sequence_count, compare_same_sequence, same_sequence_summaries, sequence_index, entry_ntc_classes, entry_ntc_steps, entry_assemblies, entry_napasco,
         entry_layouts_2d, ids_not_found } from "./search.js";
import { query, DatabaseUnavailable, with_download_time } from "./db.js";
import { gate, limit } from "./gate.js";
import { stored_card_numbers, card_numbers_of } from "./card_numbers.js";
import { client_error_line, log_budget } from "./client_error.js";
import { page_policy } from "./csp.js";
import { build_assembly } from "./assembly.js";
import { zip_one } from "./cif_zip.js";
import help from "./help_texts.js";
import { LEVELS } from "./help_guide.js";
import { citation_ris, citation_bibtex, citation_text, unpublished, short_name, full_name } from "./cite.js";
import { did_you_mean, box_suggestions, warm_box_names, warm_vocabulary } from "./suggest.js";
import { public_registry, columns_answering, POLYMER_TYPE_ALIASES, ID_MAX } from "./filters.js";
import { detail_rows, molecule_groups, base_pair_section, fasta_of,
         entry_fasta, base_pair_export, base_pairs_csv, sequence_map, sequence_map_text, two_fold_copies, arc_summary,
         arc_views, ntc_section, ntc_step_rows, napasco_section } from "./detail.js";

const app = express();

// Control characters stripped once, before any route reads :id.
app.param("id", (req, res, next, id) => {
    req.params.id = id.replace(/[\x00-\x1f\x7f]/g, "");
    next();
});

// Moorhen needs SharedArrayBuffer, so the page and its frame must be cross-origin isolated.
function isolate(res) {
    res.set("Cross-Origin-Opener-Policy", "same-origin");
    res.set("Cross-Origin-Embedder-Policy", "require-corp");
}

function viewer_headers(res) {
    isolate(res);
    res.set("Cross-Origin-Resource-Policy", "same-origin");
}

// Whether the 3D can be shown at all: Moorhen's runtime is 114 MB that is
// not in git, so a checkout that has not run scripts/sync-viewer-assets.sh
// has none of it. The page reads this and offers the 1D and 2D alone rather
// than opening a viewer that cannot draw.
export const viewer_installed = existsSync(path.join(import.meta.dirname, "public", "moorhen", "napair-worker.js"));

// The 3D viewer's runtime files (Moorhen's wasm and monomer library, the
// NAPAIR module and its worker, the curated pairs), put there by
// scripts/sync-viewer-assets.sh. They need the isolation headers: a
// page that is cross-origin isolated may only start a worker whose own
// script carries COEP, and the browser reports the refusal as an error event
// with no message, so serving these as ordinary static files breaks the
// viewer with nothing to go on.
app.use("/moorhen", express.static(path.join(import.meta.dirname, "public", "moorhen"), {
    setHeaders: viewer_headers,
    maxAge: "7d"
}));

// style.css and cana.js keep their names when they change, so the browser asks
// again each time (a short 304 when unchanged). Fonts and pictures do not change.
app.use(express.static(path.join(import.meta.dirname, "public"), {
    setHeaders: (res, file) => {
        if (file.includes(`${path.sep}assets${path.sep}`)) res.set("Cache-Control", "public, max-age=604800");
    }
}));

const client_dir = path.resolve(process.env.CLIENT_DIR ?? path.join(import.meta.dirname, "client", "dist"));

if (!existsSync(path.join(client_dir, "index.html"))) {
    throw new Error(`No React build in ${client_dir}: run npm run build in client/, or set CLIENT_DIR`);
}

app.use("/app", express.static(path.join(client_dir, "app"), { immutable: true, maxAge: "1y" }));

// Read once: a new build means a new container, so a restart.
export const PAGE_POLICY = page_policy(readFileSync(path.join(client_dir, "index.html"), "utf8"));

// Every page is isolated: React moves to a structure in place.
function send_app(res, status = 200) {
    isolate(res);
    res.set("Content-Security-Policy", PAGE_POLICY);
    res.status(status).set("Cache-Control", "no-cache").sendFile(path.join(client_dir, "index.html"));
}

// The data only changes when new data is shipped, so a browser may reuse an
// answer for five minutes (back button, reloads). Busy and error answers say
// no-store, so a retry really asks again.
app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "public, max-age=300");
    next();
});

app.get("/api/health", async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
        await query("SELECT 1");
        res.json({ ok: true, database: "up" });
    } catch (err) {
        console.error("health check failed:", err.message);
        res.status(503).json({ ok: false, database: "down" });
    }
});

app.get("/api/stats", async (req, res) => {
    res.json(await database_stats());
});

app.get("/api/browse", async (req, res) => {
    let groups = await browse_counts();
    let option = ({ label, note, url, say, count, share }) =>
        ({ label, note: note ?? null, url, say: say ?? null, count, share });

    res.json(groups.map((g) => ({
        area: g.area, question: g.question, hint: g.hint, foot: g.foot ?? null,
        rows: g.rows.map((r) => ({
            label: r.label, count: r.count, share: r.share, url: r.url, no_url: r.no_url,
            say_yes: r.say_yes, say_no: r.say_no, options_name: r.options_name ?? null,
            more: Boolean(r.more), options: r.options.map(option)
        }))
    })));
});

app.get("/api/fields", (req, res) => {
    res.json(public_registry());
});

app.get("/api/help", (req, res) => {
    res.json(help);
});

// The long help, all three depths at once: 25 KB of wording, read once by
// /help, where the reader switches between the levels without fetching again.
app.get("/api/help/guide", (req, res) => {
    res.json(LEVELS);
});

app.get("/api/pill_counts", async (req, res) => {
    res.json(await pill_counts());
});

app.get("/", async (req, res) => {
    let query = req.originalUrl.split("?")[1];

    if (query) {
        res.redirect(301, "/search?" + query);
        return;
    }
    send_app(res);
});

function current_polymer_types(original_url) {
    let params = new URLSearchParams(original_url.split("?")[1] || "");
    let values = params.getAll("polymer_type").flatMap((v) => v.split(","));

    if (!values.some((v) => POLYMER_TYPE_ALIASES[v])) return null;

    let current = [...new Set(values.flatMap((v) => POLYMER_TYPE_ALIASES[v] || [v]))];
    params.set("polymer_type", current.join(","));
    return params.toString().replaceAll("+", "%20");
}

app.get("/search", async (req, res) => {
    // An old value would be dropped, silently widening the search.
    let rewritten = current_polymer_types(req.originalUrl);
    if (rewritten !== null) {
        res.redirect(301, "/search?" + rewritten);
        return;
    }
    send_app(res);
});

const DISPLAY = ["page", "sort", "view", "per_page", "match", "fields", "panel", "table", "proteins", "water"];

function filters_used(query) {
    return Object.keys(query).filter((k) => !DISPLAY.includes(k));
}

app.get("/report", (req, res) => {
    if (filters_used(req.query).length === 0) {
        res.redirect("/search");
        return;
    }
    send_app(res);
});

app.get("/structure/:id", async (req, res) => {
    let entry = await entry_ref(req.params.id);

    send_app(res, entry ? 200 : 404);
});

// Every other page needs no rule of its own. The four above answer first.
for (const path of [...Object.values(PAGES), ...Object.keys(UNWRITTEN).map((name) => "/" + name)]) {
    app.get(path, (req, res) => send_app(res));
}

// From the checked reference: the PDB copy has 35 papers still "To be published".
export function cited_rows(rows, c) {
    if (c?.source !== "reference") return rows;
    let published = [c.type === "preprint" ? `${c.journal} preprint` : c.journal_abbrev ?? c.journal, c.year]
        .filter(Boolean).join(" ");
    return rows.map((row) =>
        row.key === "published" ? { ...row, value: published }
        : row.key === "all_authors" && c.authors.length ? { ...row, value: c.authors.map(short_name).join(", ") }
        : row);
}

// attachment() guesses a type from the extension, so it is set after.
function send_fasta(res, filename, fasta) {
    res.attachment(filename).set("Content-Type", "text/plain; charset=utf-8").send(fasta);
}

const CITATION_FORMATS = {
    ris: { build: citation_ris,    type: "application/x-research-info-systems; charset=utf-8" },
    bib: { build: citation_bibtex, type: "application/x-bibtex; charset=utf-8" }
};
app.get("/structure/:id/citation", async (req, res) => {
    let format = CITATION_FORMATS[req.query.format];
    if (!format) {
        res.status(400).type("text").send("format must be ris or bib\n");
        return;
    }
    let entry = await entry_ref(req.params.id);
    let citation = entry && await entry_citation(entry.pdb_id);
    if (!citation) {
        res.status(404).type("text").send(`No citation for ${req.params.id}\n`);
        return;
    }
    res.attachment(`${entry.pdb_id}.${req.query.format}`).set("Content-Type", format.type)
       .send(format.build(entry.pdb_id, citation));
});

// The entry's own annotated mmCIF, for the 3D viewer.
//
// These are the files the database was loaded from: the structure, DNATCO's
// conformers and NApair's base pairs in one file. Serving them means the
// viewer draws what this site says rather than fetching the plain coordinates
// from RCSB and annotating them again in the browser, which took seconds for
// a duplex and a minute for a ribosome, and could disagree with the tables.
//
// CIF_DIR names the directory; without it the viewer falls back to RCSB.
const cif_dir = process.env.CIF_DIR ? path.resolve(process.env.CIF_DIR) : null;

export const cif_served = cif_dir !== null && existsSync(cif_dir);

// <id>_annotated.cif as NAPAIR writes it, lower case, with the plain <id>.cif
// of the older sets as a second try. Gzipped beside it is served as it is.
function cif_paths(id) {
    const lower = id.toLowerCase();
    return [`${lower}_annotated.cif`, `${lower}.cif`, `${id}_annotated.cif`, `${id}.cif`]
        .flatMap((name) => [path.join(cif_dir, name + ".gz"), path.join(cif_dir, name)]);
}

if (cif_served) {
    app.get("/cif/:id.cif", (req, res) => {
        // The id is four characters; nothing else can reach the filesystem.
        if (!/^[0-9A-Za-z]{4}$/.test(req.params.id)) {
            res.status(400).type("text").send("Not an entry id\n");
            return;
        }
        const found = cif_paths(req.params.id).find((p) => existsSync(p));
        if (!found) {
            res.status(404).type("text").send(`No CIF for ${req.params.id}\n`);
            return;
        }
        // Isolated like every other page: the viewer that fetches this is
        // cross-origin isolated and will not take a resource that is not.
        isolate(res);
        res.set("Cross-Origin-Resource-Policy", "same-origin");
        res.set("Cache-Control", "public, max-age=604800");
        res.type("chemical/x-mmcif");

        // ?assembly=1 builds the biological unit: the deposited coordinates
        // with a copy of each chain the assembly asks for under every
        // operator that is not the identity. The page's 2D already draws
        // assembly 1 by default (arc_views), so this is what makes the 3D
        // show the same molecule. Without the parameter the file goes out
        // as it is.
        const asked = String(req.query.assembly ?? "");
        if (asked === "") {
            if (found.endsWith(".gz")) res.set("Content-Encoding", "gzip");
            res.sendFile(found);
            return;
        }

        let text;
        try {
            const raw = readFileSync(found);
            text = (found.endsWith(".gz") ? gunzipSync(raw) : raw).toString("utf8");
        } catch {
            res.status(500).type("text").send("Could not read the file\n");
            return;
        }

        const built = build_assembly(text, asked === "1" || /^\d+$/.test(asked) ? asked : null);
        // Said in the headers rather than the body, so the file stays a
        // file: the viewer reads them to tell the reader what it is looking
        // at, and whether an assembly was too big to build.
        res.set("X-Assembly", built.assembly ?? "none");
        res.set("X-Assembly-Copies", String(built.copies));
        if (built.skipped !== null) res.set("X-Assembly-Skipped", built.skipped);
        res.send(built.text);
    });

    // The same file zipped, at a link that stays put so a script can fetch
    // it: /download/1EHZ.zip. Zipping a ribosome takes about a second, so a
    // few at a time; the wait stays under nginx's 30 s.
    const zip_gate = gate({ slots: 3, queue_max: 20, wait_ms: 20000,
                            message: "Too many downloads at once. Please try again in a few seconds." });

    app.get("/download/:id.zip", zip_gate, async (req, res) => {
        const id = req.params.id;
        if (!/^[0-9A-Za-z]{4}$/.test(id)) {
            res.status(400).type("text").send("Not an entry id\n");
            return;
        }
        const found = cif_paths(id).find((p) => existsSync(p));
        if (!found) {
            res.status(404).type("text").send(`No CIF for ${id}\n`);
            return;
        }
        const raw = readFileSync(found);
        const bytes = found.endsWith(".gz") ? gunzipSync(raw) : raw;
        const zip = await zip_one(path.basename(found, ".gz"), bytes);
        res.set("Cache-Control", "public, max-age=604800");
        res.attachment(`${id.toUpperCase()}.zip`);
        res.type("application/zip").send(zip);
    });

    // Every ZIP link, one per line, for downloading them all:
    //   wget -i https://a.na3db.org/download/urls.txt
    // Read from the database and the folder once an hour.
    let url_list = null;
    app.get("/download/urls.txt", async (req, res) => {
        if (!url_list || Date.now() - url_list.at > 3600_000) {
            const ids = (await query("SELECT id FROM entry ORDER BY id")).rows.map((r) => r.id)
                .filter((id) => cif_paths(id).some((p) => existsSync(p)));
            url_list = { at: Date.now(), ids };
        }
        const base = `${req.get("X-Forwarded-Proto") ?? req.protocol}://${req.get("host")}/download/`;
        res.set("Cache-Control", "public, max-age=3600");
        res.type("text").send(url_list.ids.map((id) => `${base}${id}.zip\n`).join(""));
    });
}

app.get("/structure/:id/fasta", async (req, res) => {
    let entry = await entry_ref(req.params.id);
    let na_only = req.query.only === "na";
    let fasta = entry && entry_fasta(entry.pdb_id, (await entry_contents(entry.pdb_id)).entities, { na_only });

    if (!fasta) {
        res.status(404).type("text").send(`No ${na_only ? "nucleic acid " : ""}sequence for ${req.params.id}\n`);
        return;
    }
    send_fasta(res, `${entry.pdb_id}${na_only ? "_na" : ""}.fasta`, fasta);
});

app.get("/structure/:id/fasta/:entity", async (req, res) => {
    let entry = await entry_ref(req.params.id);
    let entity = entry && (await entry_contents(entry.pdb_id)).entities
        .find((e) => e.id === req.params.entity);
    let fasta = entity && fasta_of(entry.pdb_id, entity);

    if (!fasta) {
        res.status(404).type("text").send(`No sequence for ${req.params.id} molecule ${req.params.entity}\n`);
        return;
    }
    send_fasta(res, `${entry.pdb_id}_${entity.id}.fasta`, fasta);
});

app.get("/api/source_organisms", async (req, res) => {
    res.json(await organism_suggestions("source_organisms"));
});
app.get("/api/expression_hosts", async (req, res) => {
    res.json(await organism_suggestions("expression_hosts"));
});

app.get("/api/authors", async (req, res) => {
    res.json(await name_suggestions("authors"));
});
app.get("/api/entity_names", async (req, res) => {
    res.json(await name_suggestions("entity_names"));
});
app.get("/api/ntc_classes", (req, res) => {
    res.json(ntc_suggestions());
});

app.get("/api/ligands", async (req, res) => {
    res.json(await ligand_suggestions());
});

app.get("/api/nonstandard_residues", async (req, res) => {
    res.json(await nonstandard_suggestions());
});

app.get("/api/box_suggestions", async (req, res) => {
    let problem = query_problem(req.query);
    if (problem) {
        res.status(400).json({ error: problem });
        return;
    }
    res.json(await box_suggestions(req.query));
});

app.get("/api/entries", async (req, res) => {
    let problem = query_problem(req.query);

    if (problem) {
        res.status(400).json({ error: problem });
        return;
    }

    let found = await search_entries(req.query);
    if (found.total === 0) found.suggestions = await did_you_mean(req.query);

    let answering = columns_answering(req.query);

    let stored = await stored_card_numbers(found.results.map((entry) => entry.pdb_id));
    let summaries = await Promise.all(found.results.map((entry) =>
        stored.has(entry.pdb_id) ? stored.get(entry.pdb_id) : arc_numbers(entry.pdb_id)));

    found.results = found.results.map((entry, i) =>
        ({ ...entry, card: detail_rows(entry, "card", answering), arcs: summaries[i] }));

    res.json(found);
});

app.get("/api/count", async (req, res) => {
    let problem = query_problem(req.query);

    if (problem) {
        res.status(400).json({ error: problem });
        return;
    }

    let total = await count_entries(req.query);
    res.json(total === 0 ? { total, suggestions: await did_you_mean(req.query) } : { total });
});

// Which IDs of a pasted list NA3DB holds, so the paste box can mark them before searching (13.10).
app.get("/api/ids", async (req, res) => {
    let asked = String(req.query.ids ?? "").split(",").map((p) => p.trim().toUpperCase())
        .filter((p) => /^[0-9][A-Z0-9]{3}$/.test(p));
    let ids = [...new Set(asked)].slice(0, ID_MAX);
    res.json({ not_found: ids.length ? await ids_not_found(ids) : [] });
});

app.get("/api/entries/:id", async (req, res) => {
    let ref = await entry_ref(req.params.id);

    if (!ref) {
        res.status(404).json({ error: `No entry with id ${req.params.id}` });
        return;
    }

    // Side by side: the full row counts every residue, 0.4 s for the largest entry (26.6).
    let [entry, contents, citation, same_entries] = await Promise.all([
        find_entry(ref.pdb_id), entry_contents(ref.pdb_id), entry_citation(ref.pdb_id), same_sequence_count(ref.pdb_id)]);
    res.json({ ...entry, rows: cited_rows(detail_rows(entry), citation),
               same_entries,
               entities: contents.entities, modified_nucleotides: contents.modified, citation,
               cite_text: citation && citation_text(entry.pdb_id, citation),
               cite_unpublished: citation && unpublished(citation),
               cite_authors: citation?.authors.map(full_name).join(", "),
               // Every entry can be shown in 3D, as long as this deployment
               // has the viewer's runtime beside it.
               viewer: viewer_installed });
});

app.get("/api/entries/:id/molecules", async (req, res) => {
    let entry = await entry_ref(req.params.id);

    if (!entry) {
        res.status(404).json({ error: `No entry with id ${req.params.id}` });
        return;
    }

    let [contents, residues] = await Promise.all([entry_contents(entry.pdb_id), entry_residues(entry.pdb_id)]);
    res.json(molecule_groups(contents, residues));
});

app.get("/api/entries/:id/pairs", async (req, res) => {
    let entry = await entry_ref(req.params.id);

    if (!entry) {
        res.status(404).json({ error: `No entry with id ${req.params.id}` });
        return;
    }

    let [contents, residues, pairs, ntc_classes, assemblies, napasco] = await Promise.all([
        entry_contents(entry.pdb_id), entry_residues(entry.pdb_id), entry_base_pairs(entry.pdb_id),
        entry_ntc_classes(entry.pdb_id), entry_assemblies(entry.pdb_id), entry_napasco(entry.pdb_id)]);
    let view = arc_views(contents.entities, residues, pairs, assemblies, String(req.query.assembly ?? ""));
    res.json({ ...pairs_reply(pairs, view, ntc_classes), napasco: napasco_section(napasco.overall, napasco.models, napasco.unpaired, pairs[0]?.model ?? null) });
});

// The NtC table, asked for only when it is opened: a ribosome has thousands of steps (24.59).
app.get("/api/entries/:id/ntc_steps", async (req, res) => {
    let entry = await entry_ref(req.params.id);

    if (!entry) {
        res.status(404).json({ error: `No entry with id ${req.params.id}` });
        return;
    }
    res.json({ steps: ntc_step_rows(await entry_ntc_steps(entry.pdb_id)) });
});

export function pairs_reply(pairs, { au, arcs, ...view }, ntc_classes) {
    let { layout, ...picture } = arcs ?? {};
    return { base_pairs: base_pair_section(pairs), arc_view: { ...view, arcs: arcs ? picture : null },
             ntc: ntc_section(ntc_classes) };
}

app.get("/api/entries/:id/base_pairs", async (req, res) => {
    let entry = await entry_ref(req.params.id);

    if (!entry) {
        res.status(404).json({ error: `No entry with id ${req.params.id}` });
        return;
    }

    let pairs = await entry_base_pairs(entry.pdb_id);

    if (req.query.format === "csv") {
        res.attachment(`${entry.pdb_id}_base_pairs.csv`)
           .set("Content-Type", "text/csv; charset=utf-8")
           .send(base_pairs_csv(pairs));
        return;
    }
    res.json(base_pair_export(entry.pdb_id, pairs));
});

async function arcs_of(id, asked) {
    let [contents, residues, pairs, assemblies] = await Promise.all([entry_contents(id), entry_residues(id),
                                                                     entry_base_pairs(id), entry_assemblies(id)]);
    let view = arc_views(contents.entities, residues, pairs, assemblies, asked);
    ARC_NUMBERS.set(id, { at: Date.now(), value: arc_summary(view.au) });
    return view;
}

// The search cards' pair numbers for entries not yet in card_numbers (034), kept an hour per entry.
const ARC_NUMBERS = new Map();
const HOUR = 3600 * 1000;

// Each one reads a whole entry, so two at a time for the whole server: a page of 100 ribosomes with no
// stored rows used to fill the connection pool, and every other request waited or got a 503 (26.6).
const two_at_a_time = limit(2);
const ARC_READS = new Map();

async function arc_numbers(id) {
    let kept = ARC_NUMBERS.get(id);
    if (kept && Date.now() - kept.at <= HOUR) return kept.value;
    if (!ARC_READS.has(id)) {
        ARC_READS.set(id, two_at_a_time(async () => {
            let value = await card_numbers_of(id);
            ARC_NUMBERS.set(id, { at: Date.now(), value });
            return value;
        }).finally(() => ARC_READS.delete(id)));
    }
    return ARC_READS.get(id);
}

app.get("/api/entries/:id/arcs", async (req, res) => {
    let entry = await entry_ref(req.params.id);

    if (!entry) {
        res.status(404).json({ error: `No entry with id ${req.params.id}` });
        return;
    }

    let view = await arcs_of(entry.pdb_id, String(req.query.assembly ?? ""));
    res.json({ pdb_id: entry.pdb_id, title: entry.title, view: view.key,
               ...(view.arcs?.layout ?? { strands: [], pairs: [] }) });
});

app.get("/api/entries/:id/sequence_map", async (req, res) => {
    let entry = await entry_ref(req.params.id);

    if (!entry) {
        res.status(404).json({ error: `No entry with id ${req.params.id}` });
        return;
    }

    // ?model= (16.4): the 2D can show another NMR model's pairs; anything else is the first model.
    let models = await entry_pair_models(entry.pdb_id);
    let asked = Number(req.query.model);
    let model = models.includes(asked) ? asked : null;
    let [contents, tracks, pairs, { opers }] = await Promise.all([entry_contents(entry.pdb_id),
                                                       entry_sequence_tracks(entry.pdb_id),
                                                       entry_base_pairs(entry.pdb_id, undefined, model),
                                                       entry_assemblies(entry.pdb_id)]);
    let wanted = String(req.query.strands ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    let map = sequence_map(contents.entities, tracks, pairs, wanted, two_fold_copies(opers));

    if (!map) {
        res.status(404).json({ error: `${entry.pdb_id} has no nucleic-acid chain` });
        return;
    }
    if (req.query.format === "text") {
        res.attachment(`${entry.pdb_id}_${map.shown.join("_").replaceAll(":", "-")}.lbn.txt`)
           .type("text/plain; charset=utf-8")
           .send(sequence_map_text(entry.pdb_id, map));
        return;
    }
    res.json({ pdb_id: entry.pdb_id, ...map, models, model: model ?? pairs[0]?.model ?? null });
});

app.get("/api/entries/:id/layout_2d", async (req, res) => {
    let entry = await entry_ref(req.params.id);

    if (!entry) {
        res.status(404).json({ error: `No entry with id ${req.params.id}` });
        return;
    }

    res.json({ pdb_id: entry.pdb_id, chains: await entry_layouts_2d(entry.pdb_id) });
});

app.get("/api/entries/:id/same_sequence", async (req, res) => {
    let entry = await entry_ref(req.params.id);

    if (!entry) {
        res.status(404).json({ error: `No entry with id ${req.params.id}` });
        return;
    }
    res.json({ pdb_id: entry.pdb_id, groups: await same_sequence(entry.pdb_id) });
});

app.get("/api/same_sequence/compare", async (req, res) => {
    let [a, b] = [String(req.query.a ?? ""), String(req.query.b ?? "")];

    if (!/^[^:]+:[^:]+$/.test(a) || !/^[^:]+:[^:]+$/.test(b)) {
        res.status(400).json({ error: "Give two chains as ?a=ENTRY:CHAIN&b=ENTRY:CHAIN" });
        return;
    }
    if (a.toUpperCase() === b.toUpperCase()) {
        res.status(400).json({ error: "Pick two different chains" });
        return;
    }
    let result = await compare_same_sequence(a, b);
    if (result === null) {
        res.status(404).json({ error: `${a} or ${b} is not a nucleic-acid chain with a plain A, C, G, T, U sequence` });
        return;
    }
    if (result === false) {
        res.status(400).json({ error: `${a} and ${b} do not have the same sequence` });
        return;
    }
    res.json(result);
});

// "Show more" in a same-sequence table: 20 entries, a few chains each (18.23).
export const SUMMARIES_MAX = 100;

app.get("/api/same_sequence/summaries", async (req, res) => {
    let ref = String(req.query.ref ?? "");
    let chains = String(req.query.chains ?? "").split(",").filter(Boolean);
    let chain = /^[^:,]+:[^:,]+$/;

    if (!chain.test(ref) || !chains.length || !chains.every((c) => chain.test(c)) || chains.length > SUMMARIES_MAX) {
        res.status(400).json({ error: `Give ?ref=ENTRY:CHAIN&chains=ENTRY:CHAIN,... with at most ${SUMMARIES_MAX} chains` });
        return;
    }
    res.json({ summaries: await same_sequence_summaries(ref, chains) });
});

// An export holds 1 of the 10 database connections, so 2 at a time leaves 8
// for everyone browsing. A zip download asks for 4 at once and simply waits
// its turn, up to a minute as a cold download may take that long (18.24);
// a flood is turned away. nginx waits 130 s on /api/export.
export const export_gate = gate({
    slots: 2,
    queue_max: 20,
    wait_ms: 60000,
    message: "Too many downloads at once. Please try again in a few seconds."
});
app.use("/api/export", export_gate);

app.get("/api/export", async (req, res) => {
    let problem = query_problem(req.query);

    if (problem) {
        res.status(400).json({ error: problem });
        return;
    }

    res.json(await with_download_time((q) => export_entries(req.query, q)));
});

app.get("/api/export/molecules", async (req, res) => {
    let problem = query_problem(req.query);

    if (problem) {
        res.status(400).json({ error: problem });
        return;
    }

    res.json(await with_download_time((q) => export_molecules(req.query, q)));
});

app.get("/api/export/ligands", async (req, res) => {
    let problem = query_problem(req.query);

    if (problem) {
        res.status(400).json({ error: problem });
        return;
    }

    res.json(await with_download_time((q) => export_ligands(req.query, q)));
});

app.get("/api/export/dbn", async (req, res) => {
    let problem = query_problem(req.query);

    if (problem) {
        res.status(400).json({ error: problem });
        return;
    }

    res.json(await with_download_time((q) => export_dot_brackets(req.query, q)));
});

const client_error_budget = log_budget(30);

app.post("/api/client_error", express.json({ limit: "2kb" }), (req, res) => {
    let line = client_error_line(req.body);
    if (line && client_error_budget()) console.error(line);
    res.set("Cache-Control", "no-store").status(204).end();
});

// No-store: a browser must not keep this answer, or an address added later stays missing for five minutes.
app.use("/api", (req, res) => {
    res.status(404).set("Cache-Control", "no-store").json({ error: `No such endpoint: ${req.method} ${req.originalUrl}` });
});

app.use((req, res) => send_app(res, 404));

// Four arguments mark an error handler.
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    // A broken request (a lone % in the address, bad JSON, too big a body) is the reader's, not a bug: no stack in the log.
    if (err.status >= 400 && err.status < 500) {
        if (req.path.startsWith("/api")) {
            res.status(err.status).set("Cache-Control", "no-store").json({ error: "Bad request" });
            return;
        }
        send_app(res, err.status);
        return;
    }

    console.error(err);

    let away = err instanceof DatabaseUnavailable;
    let status = away ? 503 : 500;
    let message = away
        ? "The database is temporarily unavailable. Please try again shortly."
        : "Something went wrong on the server";

    if (req.path.startsWith("/api")) {
        res.status(status).set("Cache-Control", "no-store").json({ error: message });
        return;
    }

    send_app(res, status);
});

export default app;

// Only listen when run directly, so tests can import it.
if (import.meta.main) {
    const port = Number(process.env.PORT) || 4000;

    let server = app.listen(port, () => {
        console.log(`app is running on port ${port}`);
        try { warm_references(); } catch (err) { console.error("references:", err.message); }
        warm_box_names().then(() => warm_vocabulary());
        // Built now, not on the first same-sequence visit (7 s on the full archive, 18.23).
        sequence_index().catch((err) => console.error("sequence index:", err.message));
    });

    // Node as PID 1 ignores SIGTERM unless handled.
    process.on("SIGTERM", () => {
        server.close(() => process.exit(0));
    });
}
