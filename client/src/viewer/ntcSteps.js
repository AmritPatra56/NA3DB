// The backbone side of the picture: one rod per dinucleotide step, and one
// spur per residue for its sugar pucker.
//
// Both are read from the annotated mmCIF the viewer already fetched, which
// carries DNATCO's own annotation beside the coordinates:
//
//   _ndb_struct_ntc_step             which two residues each step joins
//   _ndb_struct_ntc_step_summary     its NtC and CANA class, confal, and the
//                                    closest golden step
//   _ndb_struct_sugar_step_parameters  pseudorotation P, amplitude tau and
//                                    the named pucker Pn, for both residues
//
// The wasm is not asked for any of this. It annotates base pairs, which is a
// calculation; these are values the file states, and reading them here keeps
// the C++ out of it until the drawing has settled.

/**
 * One loop of a CIF, as tags and rows of fields.
 *
 * Enough of the format for these four categories: a `loop_`, its tags, then
 * rows of whitespace-separated fields, with quoted fields kept whole because
 * atom names carry primes and are sometimes written "O5'". Multi-line
 * semicolon values do not appear in any of them.
 */
export function readLoop(text, prefix) {
    const lines = text.split("\n");
    const tags = [];
    let start = -1;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (tags.length === 0) {
            if (line.startsWith(prefix)) { tags.push(line.split(/\s+/)[0]); start = i + 1; }
            continue;
        }
        if (line.startsWith(prefix)) { tags.push(line.split(/\s+/)[0]); start = i + 1; continue; }
        break;
    }
    if (tags.length === 0) return { tags, rows: [] };

    const rows = [];
    for (let i = start; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line === "" || line.startsWith("#")) continue;
        if (line.startsWith("_") || line.startsWith("loop_") || line.startsWith("data_")) break;
        const fields = line.match(/'[^']*'|"[^"]*"|\S+/g) ?? [];
        if (fields.length !== tags.length) continue;
        rows.push(fields.map((f) => (/^['"].*['"]$/.test(f) ? f.slice(1, -1) : f)));
    }
    return { tags, rows };
}

/** Rows as objects keyed by the part of the tag after the dot. */
function records(text, prefix) {
    const { tags, rows } = readLoop(text, prefix);
    const keys = tags.map((t) => t.slice(t.indexOf(".") + 1));
    return rows.map((fields) => Object.fromEntries(keys.map((k, i) => [k, fields[i]])));
}

const nothing = (v) => v === undefined || v === "" || v === "." || v === "?";
const value = (v) => (nothing(v) ? null : v);
const number = (v) => (nothing(v) ? null : Number(v));

/**
 * Where a residue's sugar sits on the pseudorotation wheel, in three tiers.
 *
 * P is an angle and its ten named sectors are 36 degrees apart, starting at
 * C3'-endo (0) and running C4'-exo, O4'-endo, C1'-exo, C2'-endo (144),
 * C3'-exo, C4'-endo, O4'-exo, C1'-endo, C2'-exo. North and south are the two
 * deep wells either side, each with its neighbours; east and west are the
 * shallow crossings between them, and are what is worth noticing: over
 * 300 annotated entries they are 1.1% of residues, against 78% north and
 * 21% south. Grouping by name rather than by a threshold on P keeps the
 * boundaries DNATCO's rather than ours.
 */
export const PUCKER_TIER = {
    C3end: "north", C4exo: "north", C2exo: "north",
    C2end: "south", C1exo: "south", C3exo: "south",
    O4end: "other", C4end: "other", O4exo: "other", C1end: "other"
};

export const puckerTier = (pn) => PUCKER_TIER[pn] ?? "other";

/** "A" + 3 + insertion code: how a residue is named on both sides here. */
const residueKey = (chain, seq, ins) => `${chain}|${seq}|${nothing(ins) ? "" : ins}`;

/**
 * The anchor atoms of every nucleotide in one model: C5', and the glycosidic
 * nitrogen the pair rods already end on.
 *
 * C5' rather than the phosphate, which the backbone rods used to run
 * between. A chain's first nucleotide carries no phosphate -- half of them
 * do not, across 236 nucleic chains -- so every chain lost its first step
 * to an atom that was never going to be there. C5' belongs to the residue
 * itself and is in 14,660 of 14,662 nucleotides, against 99.3% for P.
 *
 * The first altloc of an atom wins, which is the same choice the rods make:
 * a second conformation would otherwise draw a second rod a fraction of an
 * angstrom away from the first.
 */
export function anchorAtoms(text, model = 1) {
    const { tags, rows } = readLoop(text, "_atom_site.");
    const at = Object.fromEntries(tags.map((t, i) => [t.slice("_atom_site.".length), i]));
    // C5' is where the backbone rods run between, and C1' is the other end
    // of the glycosidic bond, which is the direction a pair would have gone
    // in and so what a half rod on an unpaired base needs.
    const want = new Set(["C5'", "N9", "N1", "C1'"]);
    const atoms = new Map();

    for (const fields of rows) {
        const name = fields[at.label_atom_id]?.replace(/["']/g, (c) => (c === '"' ? "" : c));
        if (!want.has(name)) continue;
        if (Number(fields[at.pdbx_PDB_model_num] ?? 1) !== model) continue;

        const key = residueKey(fields[at.auth_asym_id], fields[at.auth_seq_id],
                               fields[at.pdbx_PDB_ins_code]);
        let found = atoms.get(key);
        if (found === undefined) { found = {}; atoms.set(key, found); }
        if (found[name] !== undefined) continue;
        found[name] = [Number(fields[at.Cartn_x]), Number(fields[at.Cartn_y]), Number(fields[at.Cartn_z])];
        found.comp ??= fields[at.label_comp_id];
    }

    // A purine pairs through N9 and a pyrimidine through N1, and no residue
    // has both, so one lookup serves either.
    for (const found of atoms.values()) found.base = found.N9 ?? found.N1 ?? null;
    return atoms;
}

/**
 * The steps of one model, with everything a rod needs to be drawn and
 * labelled. Steps whose anchor atoms are missing are counted rather than
 * dropped silently, though with C5' as the anchor there are almost none:
 * two nucleotides in fourteen thousand lack one.
 */
export function ntcSteps(text, model = 1) {
    const atoms = anchorAtoms(text, model);
    const summary = new Map(records(text, "_ndb_struct_ntc_step_summary.").map((r) => [r.step_id, r]));
    const sugar = new Map(records(text, "_ndb_struct_sugar_step_parameters.").map((r) => [r.step_id, r]));

    const steps = [];
    const residues = new Map();
    let unplaceable = 0;

    for (const row of records(text, "_ndb_struct_ntc_step.")) {
        if (Number(row.PDB_model_number ?? 1) !== model) continue;

        const ends = [1, 2].map((n) => {
            const chain = row[`auth_asym_id_${n}`];
            const seq = row[`auth_seq_id_${n}`];
            const ins = row[`PDB_ins_code_${n}`];
            const key = residueKey(chain, seq, ins);
            const pucker = sugar.get(row.id);
            return {
                key, chain, seq,
                comp: value(row[`label_comp_id_${n}`]),
                atoms: atoms.get(key) ?? null,
                pn: value(pucker?.[`Pn_${n}`]),
                p: number(pucker?.[`P_${n}`]),
                tau: number(pucker?.[`tau_${n}`])
            };
        });

        const s = summary.get(row.id);
        const step = {
            id: row.id,
            name: value(row.name),
            ntc: value(s?.assigned_NtC),
            cana: value(s?.assigned_CANA),
            confal: number(s?.confal_score),
            rmsd: number(s?.cartesian_rmsd_closest_NtC_representative),
            golden: value(s?.closest_step_golden),
            ends,
            // C5' to C5', the backbone the step runs along.
            from: ends[0].atoms?.["C5'"] ?? null,
            to: ends[1].atoms?.["C5'"] ?? null,
            label: `${ends[0].chain}/${ends[0].comp}${ends[0].seq} → ${ends[1].chain}/${ends[1].comp}${ends[1].seq}`
        };
        if (step.from === null || step.to === null) unplaceable++;
        steps.push(step);

        // A residue is the second end of one step and the first of the next,
        // which say the same thing about its sugar. The first writing wins
        // and the rest are a check, not a conflict.
        for (const end of ends) {
            if (end.pn === null || residues.has(end.key)) continue;
            residues.set(end.key, end);
        }
    }

    // The spur is the sugar: from the glycosidic nitrogen the pair rod ends
    // on, across the ring to C5', where the step rod takes over. The three
    // meet end to end, so a rung, a sugar and a step read as one chain.
    const spurs = [];
    for (const residue of residues.values()) {
        const from = residue.atoms?.base ?? null;
        const to = residue.atoms?.["C5'"] ?? null;
        if (from === null || to === null) continue;
        spurs.push({
            key: residue.key, chain: residue.chain, seq: residue.seq, comp: residue.comp,
            pn: residue.pn, p: residue.p, tau: residue.tau, tier: puckerTier(residue.pn),
            from, to,
            label: `${residue.chain}/${residue.comp}${residue.seq} · ${residue.pn}`
        });
    }

    return { model, steps, spurs, unplaceable, runs: runsOf(steps) };
}

/**
 * The steps in unbroken order along each chain.
 *
 * A run is what can be drawn as one continuous curve: consecutive steps
 * whose phosphates are all in the file and where each step starts at the
 * residue the one before it ended on. A 5' terminus, a chain break or a
 * missing phosphate ends a run, which is what keeps a smooth line from
 * being drawn through a gap that is not there.
 */
export function runsOf(steps) {
    const runs = [];
    let current = null;

    for (const step of steps) {
        const joins = current !== null &&
            current.at(-1).ends[1].key === step.ends[0].key &&
            current.at(-1).to === step.from;
        if (step.from === null || step.to === null) { current = null; continue; }
        if (joins) { current.push(step); continue; }
        current = [step];
        runs.push(current);
    }
    return runs;
}
