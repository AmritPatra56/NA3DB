// Writes taxonomy.json from NCBI Taxonomy for every taxon in the database. Run: node --env-file=.env db/fetch_taxonomy.mjs
// Or from a list of taxon ids, one per line, taken from another database (the live one):
//   node db/fetch_taxonomy.mjs --ids taxids.txt

import { readFileSync, writeFileSync } from "node:fs";
import { query, close } from "../db.js";

const EFETCH = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi";
const BATCH = 200;
// NCBI allows three requests a second without an API key.
const PAUSE_MS = 400;
const OUT = new URL("../taxonomy.json", import.meta.url);

const TAXIDS = `
    SELECT DISTINCT t FROM (
        SELECT pdbx_host_org_ncbi_taxonomy_id AS t FROM entity_src_gen
        UNION SELECT pdbx_gene_src_ncbi_taxonomy_id FROM entity_src_gen
        UNION SELECT pdbx_ncbi_taxonomy_id FROM entity_src_nat
        UNION SELECT ncbi_taxonomy_id FROM pdbx_entity_src_syn) x
     WHERE t IS NOT NULL ORDER BY t`;

const decode = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"")
                       .replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const all = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, "g"))].map((m) => decode(m[1]));
const one = (xml, tag) => all(xml, tag)[0];

// Lineage cut out first: it holds <Taxon> records of its own.
function parse(record) {
    let lineage_xml = record.match(/<LineageEx>([\s\S]*?)<\/LineageEx>/)?.[1] ?? "";
    let own = record.replace(/<LineageEx>[\s\S]*?<\/LineageEx>/, "");
    let other = own.match(/<OtherNames>([\s\S]*?)<\/OtherNames>/)?.[1] ?? "";

    return {
        taxid: Number(one(own, "TaxId")),
        aka: all(own.match(/<AkaTaxIds>([\s\S]*?)<\/AkaTaxIds>/)?.[1] ?? "", "TaxId").map(Number),
        name: one(own, "ScientificName"),
        common: [...new Set([...all(other, "GenbankCommonName"), ...all(other, "CommonName")])],
        synonyms: [...new Set([...all(other, "Synonym"), ...all(other, "EquivalentName")])],
        acronyms: [...new Set([...all(other, "GenbankAcronym"), ...all(other, "Acronym")])],
        lineage: [...lineage_xml.matchAll(/<Taxon>([\s\S]*?)<\/Taxon>/g)]
            .map((m) => one(m[1], "ScientificName"))
    };
}

async function fetch_batch(ids) {
    let url = `${EFETCH}?db=taxonomy&retmode=xml&tool=na3db&id=${ids.join(",")}`;
    let res = await fetch(url);
    if (!res.ok) throw new Error(`NCBI answered ${res.status} for ${ids.length} ids`);
    let xml = await res.text();
    let flat = xml.replace(/<LineageEx>[\s\S]*?<\/LineageEx>/g, (m) => m.replaceAll("Taxon>", "LTaxon>"));
    return [...flat.matchAll(/<Taxon>([\s\S]*?)<\/Taxon>/g)]
        .map((m) => parse(m[1].replaceAll("LTaxon>", "Taxon>")));
}

let from_file = process.argv.indexOf("--ids");
let ids;
if (from_file > 0) {
    ids = readFileSync(process.argv[from_file + 1], "utf8").split(/\s+/).filter(Boolean).map(Number);
    if (ids.some((id) => !Number.isInteger(id))) throw new Error("--ids: one taxon id per line");
} else {
    ids = (await query(TAXIDS)).rows.map((r) => Number(r.t));
}
await close();

let taxa = {};
for (let i = 0; i < ids.length; i += BATCH) {
    let batch = ids.slice(i, i + BATCH);
    for (const t of await fetch_batch(batch)) {
        // A merged id comes back under its new number; filed under ours.
        let ours = [t.taxid, ...t.aka].filter((id) => batch.includes(id));
        let { aka, ...kept } = t;
        for (const id of ours) taxa[id] = { ...kept, taxid: id, current: t.taxid };
    }
    await new Promise((r) => setTimeout(r, PAUSE_MS));
}

let missing = ids.filter((id) => !taxa[id]);
if (missing.length) {
    console.error(`NCBI returned nothing for ${missing.length} ids: ${missing.join(", ")}`);
    process.exitCode = 1;
}

writeFileSync(OUT, JSON.stringify({ source: EFETCH, fetched: new Date().toISOString().slice(0, 10),
                                    taxa }, null, 1) + "\n");
console.log(`${Object.keys(taxa).length} of ${ids.length} taxa written to taxonomy.json`);
