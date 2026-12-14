// Test helper: puts made-up NApair pairs for one entry into the database, with every row they link to
// (entity, chain, residue, symmetry operator, overall and model rows), so a test needs only the pairs.
// Each pair: { model, a1, s1, c1, a2, s2, c2, family, copy2 } (chain, position, residue of each base;
// copy2 is the second base's symmetry operator, "1" when left out). Author numbers equal the positions.
// A position of null is a free nucleotide (18.22): its chain is a non-polymer entity of that residue,
// with no position, and author number 101.
const FAMILIES = ["cWW", "tWW", "cWH", "tWH", "cWS", "tWS", "cHH", "tHH", "cHS", "tHS", "cSS", "tSS"];
const EDGE = { W: "Watson-Crick", H: "Hoogsteen", S: "Sugar" };
const IDENTITY = ["identity operation", 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

// start: the first pair's id, to add pairs to an entry that has some.
export async function insert_napair_pairs(q, entry, pairs, start = 1) {
    await q(`INSERT INTO entry (id) VALUES ($1) ON CONFLICT DO NOTHING`, [entry]);
    let free = new Map(pairs.flatMap((p) => [[p.a1, p.s1, p.c1], [p.a2, p.s2, p.c2]]).filter(([, s]) => s == null)
        .map(([chain, , comp]) => [chain, comp]));
    for (const [chain, comp] of free) {
        await q(`INSERT INTO entity (id, entry_id, type) VALUES ($2, $1, 'non-polymer') ON CONFLICT DO NOTHING`, [entry, `F${chain}`]);
        await q(`INSERT INTO pdbx_entity_nonpoly (entity_id, entry_id, comp_id) VALUES ($2, $1, $3) ON CONFLICT DO NOTHING`,
                [entry, `F${chain}`, comp]);
        await q(`INSERT INTO struct_asym (id, entry_id, entity_id) VALUES ($2, $1, $3) ON CONFLICT DO NOTHING`, [entry, chain, `F${chain}`]);
    }
    let chains = [...new Set(pairs.flatMap((p) => [p.a1, p.a2]))].filter((c) => !free.has(c));
    for (const chain of chains) {
        await q(`INSERT INTO entity (id, entry_id) VALUES ('1', $1) ON CONFLICT DO NOTHING`, [entry]);
        await q(`INSERT INTO struct_asym (id, entry_id, entity_id)
                 SELECT $2::text, $1::text, '1'
                  WHERE NOT EXISTS (SELECT 1 FROM struct_asym WHERE entry_id = $1::text AND id = $2::text)`, [entry, chain]);
    }
    let entity = new Map((await q(`SELECT id, entity_id FROM struct_asym WHERE entry_id = $1`, [entry])).rows
        .map((r) => [r.id, r.entity_id]));
    for (const [chain, seq, comp] of pairs.flatMap((p) => [[p.a1, p.s1, p.c1], [p.a2, p.s2, p.c2]]).filter(([, s]) => s != null)) {
        await q(`INSERT INTO pdbx_poly_seq_scheme (entry_id, asym_id, entity_id, seq_id, mon_id, pdb_strand_id, auth_seq_num)
                 SELECT $1::text, $2::text, $3::text, $4::int, $5::text, $2::text, $4::text
                  WHERE NOT EXISTS (SELECT 1 FROM pdbx_poly_seq_scheme
                                     WHERE (entry_id, asym_id, entity_id, seq_id, mon_id) = ($1::text, $2::text, $3::text, $4::int, $5::text))`,
                [entry, chain, entity.get(chain), seq, comp]);
    }
    for (const oper of new Set(["1", ...pairs.map((p) => p.copy2 ?? "1")])) {
        await q(`INSERT INTO pdbx_struct_oper_list (entry_id, id, type, matrix_1_1, matrix_1_2, matrix_1_3, vector_1,
                     matrix_2_1, matrix_2_2, matrix_2_3, vector_2, matrix_3_1, matrix_3_2, matrix_3_3, vector_3)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) ON CONFLICT DO NOTHING`,
                [entry, oper, ...IDENTITY]);
    }
    await q(`INSERT INTO ndb_base_pair_overall (entry_id) VALUES ($1) ON CONFLICT DO NOTHING`, [entry]);
    for (const model of new Set(pairs.map((p) => p.model))) {
        await q(`INSERT INTO ndb_base_pair_overall_model (entry_id, pdb_model_num) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                [entry, model]);
    }
    for (const [i, p] of pairs.entries()) {
        await q(`INSERT INTO ndb_base_pair_list (entry_id, id, pdb_model_num,
                     label_asym_id_1, label_entity_id_1, label_seq_id_1, label_comp_id_1, struct_oper_id_1, auth_asym_id_1, auth_seq_id_1,
                     label_asym_id_2, label_entity_id_2, label_seq_id_2, label_comp_id_2, struct_oper_id_2, auth_asym_id_2, auth_seq_id_2)
                 VALUES ($1, $2, $3, $4::text, $5, $6::int, $7, '1', $4::text, $13, $8::text, $9, $10::int, $11, $12, $8::text, $14)`,
                [entry, start + i, p.model, p.a1, entity.get(p.a1), p.s1, p.c1, p.a2, entity.get(p.a2), p.s2, p.c2, p.copy2 ?? "1",
                 String(p.s1 ?? 101), String(p.s2 ?? 101)]);
        let f = p.family;
        await q(`INSERT INTO ndb_base_pair_annotation (entry_id, id, base_pair_id, orientation, base_1_edge, base_2_edge,
                     lw_family_num, lw_family_name, class, sub_class)
                 VALUES ($1, $2::int, $2::int, $3, $4, $5, $6, $7, $8, $9)`,
                [entry, start + i, f[0] === "c" ? "cis" : "trans", EDGE[f[1]], EDGE[f[2]], FAMILIES.indexOf(f) + 1, f,
                 `${f}_x`, `${f}_x_1`]);
    }
}
