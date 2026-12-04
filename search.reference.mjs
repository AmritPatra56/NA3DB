// Reference implementation for tests only; the app never imports it.

import entries from "./entries.json" with { type: "json" };

const TEXT = ["entry_id", "author_name", "confal_min", "confal_max", "napasco_min", "napasco_max", "assigned_ntc",
              "entity_name", "source_organism", "nonstandard_residue"];
const PILL = ["experimental_method", "polymer_type", "monomer_flag"];

function to_filters(q) {
    let f = {};
    for (const k of TEXT) f[k] = q[k] === undefined ? "" : String(q[k]);
    for (const k of PILL) {
        f[k] = q[k] === undefined ? []
             : String(q[k]).split(",").map((s) => s.trim())
                           .filter((s) => s !== "" && s !== "any");
    }
    return f;
}

function text_matches(value, filter) {
    if (filter === "") return true;
    if (!value) return false;
    return value.toLowerCase().includes(filter.toLowerCase());
}

function pill_matches(value, selected) {
    if (selected.length === 0) return true;
    return selected.includes(value);
}

const OLD_POLYMER_TYPES = {
    "Nucleic acid": ["DNA", "RNA", "DNA/RNA"],
    "Protein/NA":   ["Protein/DNA", "Protein/RNA", "Protein/DNA/RNA"]
};
const expand_polymer_types = (values) => values.flatMap((v) => OLD_POLYMER_TYPES[v] || [v]);

function seeded_organism(e) {
    return e.source_organism || (e.polymer_type === "RNA" ? "synthetic construct" : null);
}

function matches(entry, f) {
    if (!text_matches(entry.pdb_id, f.entry_id)) return false;
    if (!text_matches(entry.author, f.author_name)) return false;
    if (!text_matches(entry.assigned_ntc, f.assigned_ntc)) return false;
    if (!text_matches(entry.entity_name, f.entity_name)) return false;
    if (!text_matches(seeded_organism(entry), f.source_organism)) return false;
    if (f.nonstandard_residue !== "") {
        let codes = (entry.nonstandard_residue ?? "").split(",").map((c) => c.trim().toUpperCase());
        if (!codes.includes(f.nonstandard_residue.trim().toUpperCase())) return false;
    }

    if (!pill_matches(entry.method, f.experimental_method)) return false;
    if (!pill_matches(entry.polymer_type, expand_polymer_types(f.polymer_type))) return false;
    if (!pill_matches(entry.monomer_flag, f.monomer_flag)) return false;

    if (f.confal_min !== "" || f.confal_max !== "") {
        if (entry.confal_score === null) return false;
        if (f.confal_min !== "" && entry.confal_score < Number(f.confal_min)) return false;
        if (f.confal_max !== "" && entry.confal_score > Number(f.confal_max)) return false;
    }
    if (f.napasco_min !== "" || f.napasco_max !== "") {
        let score = entry.napasco_score ?? null;
        if (score === null) return false;
        if (f.napasco_min !== "" && score < Number(f.napasco_min)) return false;
        if (f.napasco_max !== "" && score > Number(f.napasco_max)) return false;
    }
    return true;
}

export function reference_ids(query_params) {
    let f = to_filters(query_params);
    return entries.filter((e) => matches(e, f))
                  .map((e) => e.pdb_id)
                  .sort((a, b) => a.localeCompare(b));
}
