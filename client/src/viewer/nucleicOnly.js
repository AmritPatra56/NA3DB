import { readLoop } from "./ntcSteps.js";

/**
 * The nucleotides of one model, as a document Moorhen can load.
 *
 * What the wasm's structure_view used to hand over, made here instead. The
 * filtering is not cosmetic: the file holds the protein, the waters and
 * every model, and loading all of it would put a ribosome's protein on
 * screen whether or not the Protein switch is on, and lay twenty NMR models
 * over each other.
 *
 * A residue counts as a nucleotide when it has a C1', which is the sugar
 * and so the thing that makes it one. Everything before the atom_site loop
 * is kept as it stands -- the cell, the symmetry, the entities -- because
 * coot reads more of a file than its coordinates.
 */
export function nucleicOnly(text, model = 1) {
    const lines = text.split("\n");
    let first = -1;
    const tags = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line.startsWith("_atom_site.")) continue;
        if (first === -1) first = i;
        tags.push(line.split(/\s+/)[0]);
        if (!lines[i + 1]?.trim().startsWith("_atom_site.")) break;
    }
    if (first === -1) return text;

    const at = Object.fromEntries(tags.map((t, i) => [t.slice("_atom_site.".length), i]));
    const { rows } = readLoop(text, "_atom_site.");

    const key = (row) => `${row[at.label_asym_id]}|${row[at.auth_seq_id]}|${row[at.pdbx_PDB_ins_code] ?? ""}`;
    const sugars = new Set();
    for (const row of rows) {
        if (row[at.label_atom_id]?.replace(/"/g, "") === "C1'") sugars.add(key(row));
    }

    const kept = rows.filter((row) =>
        sugars.has(key(row)) && Number(row[at.pdbx_PDB_model_num] ?? 1) === model);

    const widths = tags.map((_, i) => Math.max(...kept.map((r) => r[i].length), 1) + 2);
    const body = kept.map((r) => " " + r.map((f, i) => f.padEnd(widths[i])).join("").trimEnd());

    return [...lines.slice(0, first), ...tags, ...body, "#", ""].join("\n");
}
