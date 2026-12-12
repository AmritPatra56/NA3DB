// Building a biological assembly from an annotated mmCIF.
//
// What a file holds is what was deposited: for a third of entries that is
// part of the molecule, and the rest of it is made by applying the
// operators in _pdbx_struct_assembly_gen. The page's 2D already works this
// way -- arc_views draws assembly 1 by default and expands every pair
// across the copies (detail.js) -- so the 3D showing the deposited
// coordinates alone was the odd one out.
//
// Written here rather than in the browser so that nothing downstream has
// to know: the viewer fetches a file and draws it, the wasm annotates a
// file and finds the pairs between copies as ordinary pairs, and the step
// reader reads steps. The cost is on a server that can cache, rather than
// on every reader.

/** A copy's chain: "A" stays "A", and its images are "A-2", "A-3". */
export const copy_chain = (chain, oper) => (oper === "1" ? chain : `${chain}-${oper}`);

/**
 * One category, whether written as a loop or as one key-value block.
 *
 * Returns the tags without their category prefix, the rows as arrays of
 * fields, and where the block starts and ends in the text, so a rewritten
 * one can be spliced back in its place.
 */
export function read_category(text, prefix) {
    let tag_at = text.indexOf(`\n${prefix}`);
    if (tag_at === -1) return null;

    let loop_at = text.lastIndexOf("\nloop_", tag_at);
    let between = loop_at === -1 ? "x" : text.slice(loop_at + 6, tag_at).trim();
    let is_loop = loop_at !== -1 && between === "";

    let lines = text.slice(tag_at + 1).split("\n");
    let tags = [];
    let used = 0;

    for (const line of lines) {
        let trimmed = line.trim();
        if (!trimmed.startsWith(prefix)) break;
        tags.push(trimmed.slice(prefix.length).split(/\s+/)[0]);
        used++;
        // A key-value block carries its value on the tag's own line.
        if (!is_loop) break;
    }

    let rows = [];
    if (is_loop) {
        for (const line of lines.slice(used)) {
            let trimmed = line.trim();
            if (trimmed === "" || trimmed === "#" || trimmed === "##") break;
            if (trimmed.startsWith("_") || trimmed.startsWith("loop_") || trimmed.startsWith("data_")) break;
            let fields = trimmed.match(/'[^']*'|"[^"]*"|\S+/g) ?? [];
            if (fields.length !== tags.length) break;
            rows.push(fields);
            used++;
        }
    } else {
        // Every line of the block is one tag and one value.
        tags = [];
        let values = [];
        used = 0;
        for (const line of lines) {
            let trimmed = line.trim();
            if (!trimmed.startsWith(prefix)) break;
            let [tag, ...rest] = trimmed.split(/\s+/);
            tags.push(tag.slice(prefix.length));
            values.push(rest.join(" "));
            used++;
        }
        rows = [values];
    }

    let start = tag_at + 1;
    let end = start + lines.slice(0, used).reduce((n, l) => n + l.length + 1, 0);
    return { tags, rows, is_loop, start, end };
}

const unquote = (v) => (/^['"].*['"]$/.test(v) ? v.slice(1, -1) : v);
const index_of = (tags) => Object.fromEntries(tags.map((t, i) => [t, i]));

/** The operators, each as [r11 r12 r13 t1 r21 ... t3]. */
export function operators(text) {
    let found = read_category(text, "_pdbx_struct_oper_list.");
    let opers = new Map();
    if (found === null) return opers;
    let at = index_of(found.tags);
    for (const row of found.rows) {
        let m = [];
        for (let i = 1; i <= 3; i++) {
            for (let j = 1; j <= 3; j++) m.push(Number(row[at[`matrix[${i}][${j}]`]]));
            m.push(Number(row[at[`vector[${i}]`]]));
        }
        if (m.some(Number.isNaN)) continue;
        opers.set(unquote(row[at.id]), m);
    }
    return opers;
}

/** The assemblies, each with the chains and operator expression of its parts. */
export function assemblies(text) {
    let found = read_category(text, "_pdbx_struct_assembly_gen.");
    if (found === null) return [];
    let at = index_of(found.tags);
    let by_id = new Map();
    for (const row of found.rows) {
        let id = unquote(row[at.assembly_id]);
        let gens = by_id.get(id) ?? by_id.set(id, []).get(id);
        gens.push({
            expr: unquote(row[at.oper_expression]),
            chains: unquote(row[at.asym_id_list]).split(",").map((c) => c.trim()).filter(Boolean)
        });
    }
    return [...by_id].map(([id, gens]) => ({ id, gens }));
}

const compose = (a, b) => {
    let m = [];
    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) m.push(a[4 * i] * b[j] + a[4 * i + 1] * b[4 + j] + a[4 * i + 2] * b[8 + j]);
        m.push(a[4 * i] * b[3] + a[4 * i + 1] * b[7] + a[4 * i + 2] * b[11] + a[4 * i + 3]);
    }
    return m;
};

/**
 * The operators an expression asks for, in order.
 *
 * "1,2,3" is a list and "(1-60)(61-88)" is a product of two lists, which is
 * how a capsid is written: 60 rotations of each of 28 placements.
 */
export function expression_ops(expr, opers) {
    let groups = [...expr.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
    if (groups.length === 0) groups = [expr];

    let out = [{ key: "", m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] }];
    for (const group of groups) {
        let ids = group.split(",").flatMap((part) => {
            let range = part.trim().match(/^(\d+)-(\d+)$/);
            if (range === null) return [part.trim()];
            let list = [];
            for (let n = Number(range[1]); n <= Number(range[2]); n++) list.push(String(n));
            return list;
        });
        out = out.flatMap((so_far) =>
            ids.map((id) => {
                let m = opers.get(id);
                if (m === undefined) return null;
                return { key: so_far.key === "" ? id : `${so_far.key}x${id}`, m: compose(so_far.m, m) };
            }).filter((o) => o !== null));
    }
    return out;
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const is_identity = (m) => m.every((v, i) => Math.abs(v - IDENTITY[i]) < 1e-6);

const apply = (m, x, y, z) => [
    m[0] * x + m[1] * y + m[2] * z + m[3],
    m[4] * x + m[5] * y + m[6] * z + m[7],
    m[8] * x + m[9] * y + m[10] * z + m[11]
];

/**
 * A loop body, laid out in columns the way the file lays its own out.
 *
 * The widths come from the rows being written rather than the rows that
 * were read: a copy's chain ("A-2") is longer than the chain it came from
 * ("A"), and a column sized for the original runs its fields together --
 * "A-21" where the file means chain A-2, entity 1.
 */
function loop_body(rows) {
    const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)) + 2);
    return rows.map((r) => " " + r.map((f, i) => f.padEnd(widths[i])).join("").trimEnd()).join("\n");
}

/**
 * The copies an assembly asks for: which chain takes which operator, with
 * the identity first so the deposited coordinates stay as they are.
 */
export function assembly_copies(text, id = null) {
    let all = assemblies(text);
    if (all.length === 0) return null;
    let chosen = id === null ? all[0] : all.find((a) => a.id === String(id));
    if (chosen === undefined) return null;

    let opers = operators(text);
    let copies = [];
    for (const gen of chosen.gens) {
        for (const op of expression_ops(gen.expr, opers)) {
            for (const chain of gen.chains) {
                if (copies.some((c) => c.chain === chain && c.key === op.key)) continue;
                copies.push({ chain, key: op.key, m: op.m, identity: is_identity(op.m) });
            }
        }
    }
    return { id: chosen.id, copies };
}

/**
 * How many atoms an assembly may have before it is not worth drawing.
 *
 * A capsid is sixty copies of everything and nothing can usefully be seen
 * in it here. Past this the deposited coordinates are served instead, and
 * the viewer says so, which is how the arc view handles the same problem
 * (ARC_PAIR_MAX in detail.js).
 */
export const ASSEMBLY_ATOM_MAX = 400_000;

/** The loops whose rows name a chain and so have to follow the copies. */
const CHAIN_LOOPS = [
    { prefix: "_ndb_struct_ntc_step.", chains: ["label_asym_id_1", "label_asym_id_2"],
      auth: ["auth_asym_id_1", "auth_asym_id_2"], id: "id" },
    { prefix: "_ndb_struct_ntc_step_summary.", id: "step_id" },
    { prefix: "_ndb_struct_ntc_step_parameters.", id: "step_id" },
    { prefix: "_ndb_struct_sugar_step_parameters.", id: "step_id" }
];

function rewrite_atom_site(text, copies) {
    const found = read_category(text, "_atom_site.");
    if (found === null || !found.is_loop) return { text, atoms: 0 };
    const at = index_of(found.tags);
    const written = found.rows.map((r) => r.slice());
    let next_id = Math.max(...found.rows.map((r) => Number(r[at.id]) || 0)) + 1;

    for (const copy of copies) {
        if (copy.identity) continue;
        for (const row of found.rows) {
            if (row[at.label_asym_id] !== copy.chain) continue;
            const made = row.slice();
            const [x, y, z] = apply(copy.m, Number(row[at["Cartn_x"]]), Number(row[at["Cartn_y"]]),
                                    Number(row[at["Cartn_z"]]));
            made[at["Cartn_x"]] = x.toFixed(3);
            made[at["Cartn_y"]] = y.toFixed(3);
            made[at["Cartn_z"]] = z.toFixed(3);
            made[at.label_asym_id] = copy_chain(row[at.label_asym_id], copy.key);
            if (at.auth_asym_id !== undefined) {
                made[at.auth_asym_id] = copy_chain(row[at.auth_asym_id], copy.key);
            }
            made[at.id] = String(next_id++);
            written.push(made);
        }
    }

    const body = loop_body(written);
    const head = found.tags.map((t) => `_atom_site.${t}`).join("\n");
    return { text: text.slice(0, found.start) + head + "\n" + body + "\n" + text.slice(found.end),
             atoms: written.length };
}

function rewrite_chain_loop(text, copies, loop, step_ids) {
    const found = read_category(text, loop.prefix);
    if (found === null || !found.is_loop) return text;
    const at = index_of(found.tags);
    const written = found.rows.map((r) => r.slice());

    for (const copy of copies) {
        if (copy.identity) continue;
        for (const row of found.rows) {
            const id = row[at[loop.id]];
            // A step belongs to a chain, so the first loop decides which of
            // them this copy takes; the other three follow by step id.
            if (loop.chains === undefined) {
                if (!step_ids.has(`${copy.key}|${id}`)) continue;
            } else if (!loop.chains.some((tag) => row[at[tag]] === copy.chain)) {
                continue;
            }
            const made = row.slice();
            made[at[loop.id]] = `${id}-${copy.key}`;
            for (const tag of [...(loop.chains ?? []), ...(loop.auth ?? [])]) {
                if (at[tag] !== undefined) made[at[tag]] = copy_chain(row[at[tag]], copy.key);
            }
            if (loop.chains !== undefined) step_ids.add(`${copy.key}|${id}`);
            written.push(made);
        }
    }

    const body = loop_body(written);
    const head = found.tags.map((t) => `${loop.prefix}${t}`).join("\n");
    return text.slice(0, found.start) + head + "\n" + body + "\n" + text.slice(found.end);
}

/**
 * The file with its assembly built: the deposited coordinates first, then a
 * copy of each chain the assembly asks for under an operator that is not the
 * identity, named the way the page names copies.
 *
 * Only the coordinates and the backbone annotation are expanded. The base
 * pair loops still describe the deposited coordinates alone, because the
 * pairs between copies are not in them -- the viewer annotates what it is
 * given and finds those itself.
 */
export function build_assembly(text, id = null, { atom_max = ASSEMBLY_ATOM_MAX } = {}) {
    const found = assembly_copies(text, id);
    if (found === null) return { text, assembly: null, copies: 0, atoms: 0, skipped: null };

    const extra = found.copies.filter((c) => !c.identity);
    if (extra.length === 0) {
        return { text, assembly: found.id, copies: 0, atoms: 0, skipped: null };
    }

    const site = read_category(text, "_atom_site.");
    const per_chain = new Map();
    for (const row of site?.rows ?? []) {
        const chain = row[index_of(site.tags).label_asym_id];
        per_chain.set(chain, (per_chain.get(chain) ?? 0) + 1);
    }
    const would_be = (site?.rows.length ?? 0) +
        extra.reduce((n, c) => n + (per_chain.get(c.chain) ?? 0), 0);
    if (would_be > atom_max) {
        return { text, assembly: found.id, copies: 0, atoms: site?.rows.length ?? 0,
                 skipped: `assembly ${found.id} would be ${would_be.toLocaleString("en-GB")} atoms` };
    }

    let out = rewrite_atom_site(text, found.copies);
    let built = out.text;
    const step_ids = new Set();
    for (const loop of CHAIN_LOOPS) built = rewrite_chain_loop(built, found.copies, loop, step_ids);

    return { text: built, assembly: found.id, copies: extra.length, atoms: out.atoms, skipped: null };
}
