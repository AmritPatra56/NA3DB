// Reading NApair's annotation out of the file instead of computing it again.
//
// The annotated mmCIF carries the whole of it beside the coordinates:
//
//   _ndb_base_pair_list        which two residues each pair joins, and under
//                              which symmetry operator each of them sits
//   _ndb_base_pair_annotation  the Leontis-Westhof class and its subclass
//   _ndb_base_pair_validation  NAPASCO, the RMSD, and the nearest curated pair
//   _ndb_base_pair_overall     the entry's score, per model
//
// The viewer used to run the NAPAIR wasm over the file to find all of this,
// which takes seconds on a duplex and a minute on a ribosome, and does it
// again for every reader. The wasm is still what answers a question the file
// does not -- the neighbourhood of one pair, and the fit of a curated
// reference onto it -- but the whole-structure view no longer waits for it.
//
// The shapes here are the wasm's own (types.ts), so nothing downstream knows
// the difference.

import { readLoop } from "./ntcSteps.js";

// null included: a residue read back out of this module has nulls where
// the file had a dot, and an insertion code of "null" is nobody's key.
const nothing = (v) => v === undefined || v === null || v === "" || v === "." || v === "?";
const value = (v) => (nothing(v) ? null : v);
const number = (v) => (nothing(v) ? null : Number(v));

function records(text, prefix) {
    const { tags, rows } = readLoop(text, prefix);
    const keys = tags.map((t) => t.slice(t.indexOf(".") + 1));
    return rows.map((fields) => Object.fromEntries(keys.map((k, i) => [k, fields[i]])));
}

/** The identity operator, under which a residue is where the file puts it. */
const IDENTITY = "1";

/**
 * One end of a pair, in the shape the viewer's Residue has.
 *
 * `display` is what the labels read: the chain, the component and the author
 * number, with the operator when the residue is a symmetry copy, which is
 * how the page writes them too.
 */
function residue(row, n) {
    const chain = value(row[`auth_asym_id_${n}`]) ?? value(row[`label_asym_id_${n}`]);
    const seq = value(row[`auth_seq_id_${n}`]) ?? value(row[`label_seq_id_${n}`]);
    const comp = value(row[`label_comp_id_${n}`]);
    const oper = value(row[`struct_oper_id_${n}`]) ?? IDENTITY;
    return {
        label_asym_id: value(row[`label_asym_id_${n}`]),
        label_entity_id: value(row[`label_entity_id_${n}`]),
        label_seq_id: value(row[`label_seq_id_${n}`]),
        label_comp_id: comp,
        pdb_ins_code: value(row[`PDB_ins_code_${n}`]),
        label_alt_id: value(row[`label_alt_id_${n}`]),
        struct_oper_id: oper,
        auth_asym_id: chain,
        auth_seq_id: seq,
        display: `${chain}/${comp}${seq}${oper === IDENTITY ? "" : ` (${oper})`}`
    };
}

/** "cWW" from "cWW_G-C", which is how the file writes a class. */
const familyOf = (cls) => (cls === null ? null : cls.split("_")[0]);

/**
 * The annotation this file states, in the shape the wasm used to return.
 *
 * Null when the file carries no base pair list at all -- an entry annotated
 * before those categories existed, or a file from somewhere else -- and the
 * caller falls back to the wasm.
 */
export function fileAnnotation(text) {
    const pairs = records(text, "_ndb_base_pair_list.");
    if (pairs.length === 0) return null;

    const annotations = new Map();
    for (const row of records(text, "_ndb_base_pair_annotation.")) {
        annotations.set(row.base_pair_id, row);
    }
    const validations = new Map();
    for (const row of records(text, "_ndb_base_pair_validation.")) {
        validations.set(row.base_pair_id, row);
    }

    const base_pairs = pairs.map((row, i) => {
        const a = annotations.get(row.id);
        const v = validations.get(row.id);
        const cls = value(a?.class);
        return {
            id: Number(row.id) || i + 1,
            // The wasm numbered annotations from 1 in its own order; a pair
            // annotated twice has two of them. Here one row is one
            // annotation, so the two numbers run together.
            annotation_id: Number(a?.id ?? row.id) || i + 1,
            model: Number(value(row.PDB_model_num) ?? 1),
            family: familyOf(cls),
            family_num: null,
            orientation: value(a?.orientation),
            base_1_edge: value(a?.base_1_edge),
            base_2_edge: value(a?.base_2_edge),
            class: cls,
            sub_class: value(a?.sub_class),
            subclass: value(a?.sub_class),
            details: value(a?.details),
            residue_1: residue(row, 1),
            residue_2: residue(row, 2),
            validation: v === undefined ? undefined : {
                rmsd: number(v.napair_rmsd),
                napasco: number(v.napasco_metric),
                annotation: value(v.napasco_annotation),
                nearest_curated_bp: value(v.nearest_curated_BP),
                details: value(v.details),
                bodyframe: null,
                hor: null
            }
        };
    });

    const models = [...new Set(base_pairs.map((p) => p.model))].sort((a, b) => a - b);
    const overall = records(text, "_ndb_base_pair_overall_model.");
    const entry = records(text, "_ndb_base_pair_overall.")[0];

    const summaryFor = (list) => ({
        napasco_global: null,
        base_pairs: list.length,
        preferred: list.filter((p) => p.validation?.annotation === "preferred").length,
        of_concern: list.filter((p) => p.validation?.annotation === "of_concern").length,
        not_applicable: list.filter((p) => p.validation?.annotation === "not_applicable").length,
        unpaired: 0
    });

    return {
        entry_id: value(entry?.entry_id) ?? "",
        source_file: null,
        software: {
            name: "NApair",
            version: value(entry?.napair_version) ?? "",
            url: null,
            bp_params_version: "",
            details: "read from the annotated file"
        },
        validated: validations.size > 0,
        summary: {
            ...summaryFor(base_pairs),
            napasco_global: number(entry?.napasco_global ?? entry?.napasco_metric)
        },
        models: models.length <= 1 ? undefined : models.map((model) => {
            const list = base_pairs.filter((p) => p.model === model);
            const said = overall.find((r) => Number(r.PDB_model_num) === model);
            return { model, ...summaryFor(list), napasco_global: number(said?.napasco_global) };
        }),
        base_pairs,
        // Nothing in the file lists the residues NApair left unpaired, so
        // they are worked out where they are needed, from the nucleotides in
        // the coordinates that no pair names (fileRods).
        unpaired: []
    };
}

/** Where a pair's end sits once the assembly has been built. */
const chainOf = (r) => (r.struct_oper_id === IDENTITY ? r.auth_asym_id : `${r.auth_asym_id}-${r.struct_oper_id}`);
const keyOf = (r) => `${chainOf(r)}|${r.auth_seq_id}|${nothing(r.pdb_ins_code) ? "" : r.pdb_ins_code}`;

/** The two classes that recede; everything else is the interesting part. */
const CANONICAL = ["cWW_A-U", "cWW_G-C"];

/** Which colour group a pair belongs to, in the mode being drawn. */
function groupOf(pair, mode) {
    if (mode === "uniform") return "paired";
    if (mode === "class") return CANONICAL.includes(pair.class ?? "") ? "canonical" : "noncanonical";
    const score = pair.validation?.napasco;
    if (score === null || score === undefined) return "unscored";
    if (score < 5) return "band0";
    if (score < 25) return "band1";
    if (score < 50) return "band2";
    if (score < 75) return "band3";
    return "band4";
}

/** Half the length of a rung, which is what a stub is. */
const STUB_LENGTH = 4.5;

/**
 * The rods for one model, measured against the coordinates in the file.
 *
 * A rung runs between the two glycosidic nitrogens, which is where the
 * wasm put it. A pair whose partner is a symmetry copy is drawn like any
 * other when that copy is in the file -- which it is once the assembly has
 * been built, because the pair list names its operator and the assembly
 * names the copy after it. Only a pair whose copy is not there is skipped,
 * and counted.
 *
 * A base in no pair gets a half rod along its own glycosidic bond, pointing
 * away from the sugar: the wasm aimed these with the base's own frame,
 * which the file does not carry, and the C1'-to-N direction is close enough
 * that a stub still reads as "here is a base, with nothing across from it".
 */
export function fileRods(annotation, atoms, { mode = "class", model = 1 } = {}) {
    const rods = [];
    const stubs = [];
    const paired = new Set();
    let symmetry_skipped = 0;
    let unplaceable = 0;

    for (const pair of annotation.base_pairs) {
        if (pair.model !== model) continue;
        const ends = [pair.residue_1, pair.residue_2];
        const found = ends.map((r) => atoms.get(keyOf(r)));
        ends.forEach((r) => paired.add(keyOf(r)));

        if (!found[0]?.base || !found[1]?.base) {
            if (ends.some((r) => r.struct_oper_id !== IDENTITY)) symmetry_skipped++;
            else unplaceable++;
            continue;
        }
        rods.push({
            annotation_id: pair.annotation_id,
            group: groupOf(pair, mode),
            class: pair.class,
            subclass: pair.sub_class,
            napasco: pair.validation?.napasco ?? null,
            from: found[0].base,
            to: found[1].base,
            label: `${pair.residue_1.display} · ${pair.residue_2.display}`
        });
    }

    let id = 0;
    for (const [key, atom] of atoms) {
        // A nucleotide, and one the annotation never named.
        if (atom.base === null || atom["C1'"] === undefined || paired.has(key)) continue;
        id++;
        const d = [0, 1, 2].map((i) => atom.base[i] - atom["C1'"][i]);
        const length = Math.hypot(...d) || 1;
        stubs.push({
            annotation_id: id,
            group: "other",
            class: null,
            subclass: null,
            napasco: null,
            from: atom.base,
            to: [0, 1, 2].map((i) => atom.base[i] + (d[i] / length) * STUB_LENGTH),
            label: key.replace(/\|$/, "").replace("|", "/")
        });
    }

    return { model, rods, stubs, symmetry_skipped, unplaceable };
}
