import test, { after } from "node:test";
import assert from "node:assert";
import { query, transaction, close } from "./db.js";
import { insert_napair_pairs } from "./napair_rows.js";
import { entry_contents, entry_citation, find_entry, search_entries, build_where,
         missing_runs, entry_base_pairs, entry_pair_models, entry_residues, entry_ntc_classes, name_suggestions } from "./search.js";
import { ntc_suggestions } from "./public/cana.js";
import { COLUMNS, FILTERS, ENTITY_NAME_LIMIT, SORTS, columns_answering } from "./filters.js";
import { detail_rows, molecule_groups, ntc_section, napasco_section, species_case, source_section, FOLD_RNA, POSITIONS_SHOWN,
         MODIFIED_ROWS_SHOWN,
         SOURCE_LISTED, base_pair_section, PAIR_LINKS_SHOWN, sequence_lines, SEQUENCE_LINE, fasta_of, base_pair_export, base_pairs_csv, curated_name,
         entry_fasta, fasta_choices } from "./detail.js";

after(() => close());

const ROLLBACK = new Error("rollback");

async function with_fixture(work) {
    let result;
    try {
        await transaction(async (q) => {
            await insert_fixture(q);
            result = await work(q);
            throw ROLLBACK;
        });
    } catch (err) {
        if (err !== ROLLBACK) throw err;
    }
    return result;
}

async function insert_fixture(q) {
    await q(`INSERT INTO entry (id) VALUES ('ZZ01')`);

    await q(`INSERT INTO entity (id, entry_id, type, pdbx_description,
                                 formula_weight, pdbx_number_of_molecules) VALUES
             ('1',  'ZZ01', 'polymer',     'Lupus La protein', 12000.5, 1),
             ('2',  'ZZ01', 'polymer',     'tRNA-Phe',          8000,   2),
             ('3',  'ZZ01', 'polymer',     'DNA template',      3000,   1),
             ('10', 'ZZ01', 'polymer',     'DNA/RNA primer',    2000,   1),
             ('4',  'ZZ01', 'non-polymer', 'MAGNESIUM ION',     24.3,   3),
             ('5',  'ZZ01', 'water',       'water',             18,     40)`);

    await q(`INSERT INTO entity_poly (entity_id, entry_id, type,
                                      pdbx_seq_one_letter_code_can) VALUES
             ('1',  'ZZ01', 'polypeptide(L)',    'MKT'),
             ('2',  'ZZ01', 'polyribonucleotide', E'GCGG\nAUUU'),
             ('3',  'ZZ01', 'polydeoxyribonucleotide', 'ACGT'),
             ('10', 'ZZ01', 'polydeoxyribonucleotide/polyribonucleotide hybrid', 'AG')`);

    await q(`INSERT INTO pdbx_entity_nonpoly (entity_id, entry_id, name, comp_id)
             VALUES ('4', 'ZZ01', 'MAGNESIUM ION', 'MG'), ('5', 'ZZ01', 'water', 'HOH')`);

    await q(`INSERT INTO struct_asym (id, entry_id, entity_id) VALUES
             ('A', 'ZZ01', '1'), ('B', 'ZZ01', '2'), ('C', 'ZZ01', '2'),
             ('D', 'ZZ01', '3'), ('E', 'ZZ01', '10'),
             ('F', 'ZZ01', '4'), ('G', 'ZZ01', '4'), ('H', 'ZZ01', '4'),
             ('I', 'ZZ01', '5')`);

    await q(`INSERT INTO pdbx_poly_seq_scheme (asym_id, entry_id, entity_id, seq_id,
                                               mon_id, pdb_strand_id) VALUES
             ('A', 'ZZ01', '1', 1, 'MET', 'P'), ('A', 'ZZ01', '1', 2, 'LYS', 'P'),
             ('B', 'ZZ01', '2', 1, 'G',   'R'), ('C', 'ZZ01', '2', 1, 'G', 'S'),
             ('D', 'ZZ01', '3', 1, 'DA',  'T'), ('E', 'ZZ01', '10', 1, 'DA', 'U')`);
}

test("lists every entity, not only entity 1", async () => {
    let c = await with_fixture((q) => entry_contents("ZZ01", q));
    assert.equal(c.entities.length, 6);
});

test("puts nucleic acids first, then protein, then ions, then water", async () => {
    let c = await with_fixture((q) => entry_contents("ZZ01", q));
    assert.deepEqual(c.entities.map((e) => e.kind),
                     ["RNA", "DNA", "DNA/RNA hybrid", "Protein", "Ion", "Water"]);
});

test("orders entity ids as numbers within a kind", async () => {
    let c = await with_fixture(async (q) => {
        await q(`UPDATE entity_poly SET type = 'polyribonucleotide'
                 WHERE entry_id = 'ZZ01' AND entity_id IN ('3', '10')`);
        return entry_contents("ZZ01", q);
    });
    assert.deepEqual(c.entities.filter((e) => e.kind === "RNA").map((e) => e.id),
                     ["2", "3", "10"]);
});

test("each entity carries its name, copies, weight and ligand code", async () => {
    let c = await with_fixture((q) => entry_contents("ZZ01", q));
    let rna = c.entities.find((e) => e.id === "2");
    let mg  = c.entities.find((e) => e.id === "4");

    assert.equal(rna.description, "tRNA-Phe");
    assert.equal(rna.copies, 2);
    assert.equal(rna.formula_weight, 8000);
    assert.equal(rna.comp_id, null);

    assert.equal(mg.comp_id, "MG");
    assert.equal(mg.sequence, null);
});

test("sequences lose the line breaks CIF wraps them with", async () => {
    let c = await with_fixture((q) => entry_contents("ZZ01", q));
    let rna = c.entities.find((e) => e.id === "2");
    assert.equal(rna.sequence, "GCGGAUUU");
    assert.equal(rna.length, 8);
});

test("each entity lists its chains, with label and author ids", async () => {
    let c = await with_fixture((q) => entry_contents("ZZ01", q));
    let rna = c.entities.find((e) => e.id === "2");
    let mg  = c.entities.find((e) => e.id === "4");

    assert.deepEqual(rna.chains.map(({ label, auth }) => ({ label, auth })),
                     [{ label: "B", auth: "R" }, { label: "C", auth: "S" }]);
    assert.deepEqual(mg.chains.map((ch) => ch.label), ["F", "G", "H"]);
    assert.equal(mg.chains[0].auth, null, "no poly_seq_scheme row for a ligand");
});

test("ignores case in the id, like find_entry", async () => {
    let c = await with_fixture((q) => entry_contents("zz01", q));
    assert.equal(c.entities.length, 6);
});

test("an entry with no entities gives an empty list, not undefined", async () => {
    let c = await with_fixture(async (q) => {
        await q(`INSERT INTO entry (id) VALUES ('ZZ02')`);
        return entry_contents("ZZ02", q);
    });
    assert.deepEqual(c.entities, []);
});

async function entity_name_of(id, q) {
    let select = COLUMNS.find((c) => c.key === "entity_name").select;
    let r = await q(`SELECT ${select} AS v FROM entry e WHERE e.id = $1`, [id]);
    return r.rows[0].v;
}

test("entity_name names every polymer, nucleic acids first", async () => {
    let v = await with_fixture((q) => entity_name_of("ZZ01", q));
    assert.equal(v, "tRNA-Phe; DNA template; DNA/RNA primer; Lupus La protein");
});

test("entity_name leaves out ligands and water", async () => {
    let v = await with_fixture((q) => entity_name_of("ZZ01", q));
    assert.ok(!v.includes("MAGNESIUM") && !v.includes("water"));
});

test("entity_name names a repeated description once", async () => {
    let v = await with_fixture(async (q) => {
        await q(`UPDATE entity SET pdbx_description = 'tRNA-Phe'
                 WHERE entry_id = 'ZZ01' AND id = '3'`);
        return entity_name_of("ZZ01", q);
    });
    assert.equal(v, "tRNA-Phe; DNA/RNA primer; Lupus La protein");
});

test("entity_name stops at the limit and says how many it left out", async () => {
    let v = await with_fixture(async (q) => {
        for (let i = 20; i < 26; i++) {
            await q(`INSERT INTO entity (id, entry_id, type, pdbx_description)
                     VALUES ($1, 'ZZ01', 'polymer', $2)`, [String(i), `Protein ${i}`]);
            await q(`INSERT INTO entity_poly (entity_id, entry_id, type)
                     VALUES ($1, 'ZZ01', 'polypeptide(L)')`, [String(i)]);
        }
        return entity_name_of("ZZ01", q);
    });
    let names = v.split("; ");
    assert.equal(names.length, ENTITY_NAME_LIMIT + 1);
    assert.equal(names[0], "tRNA-Phe");
    assert.equal(names.at(-1), `+ ${10 - ENTITY_NAME_LIMIT} more`);
});

test("find_entry and search still return entity_name", async () => {
    assert.equal((await find_entry("4TNA")).entity_name, "TRNAPHE");
    let page = await search_entries({ entry_id: "4TNA" });
    assert.equal(page.results[0].entity_name, "TRNAPHE");
});

async function matches(params, q) {
    let { where, values } = build_where(params);
    let r = await q(`SELECT e.id FROM entry e WHERE ${where}`, values);
    return r.rows.map((row) => row.id);
}

test("the entity_name filter finds an entry by a later entity", async () => {
    let found = await with_fixture((q) => matches({ entity_name: "DNA template" }, q));
    assert.ok(found.includes("ZZ01"));
});

test("the entity_name filter finds an entry by entity 10, past entity 9", async () => {
    let found = await with_fixture((q) => matches({ entity_name: "primer" }, q));
    assert.ok(found.includes("ZZ01"));
});

test("the entity_name filter still finds an entry by entity 1", async () => {
    let found = await with_fixture((q) => matches({ entity_name: "lupus" }, q));
    assert.ok(found.includes("ZZ01"));
});

test("the entity_name filter matches a name past the five the card shows", async () => {
    let found = await with_fixture(async (q) => {
        for (let i = 20; i < 26; i++) {
            await q(`INSERT INTO entity (id, entry_id, type, pdbx_description)
                     VALUES ($1, 'ZZ01', 'polymer', $2)`, [String(i), `Ribosomal protein L${i}`]);
        }
        return matches({ entity_name: "protein L25" }, q);
    });
    assert.ok(found.includes("ZZ01"));
});

test("excludes mode leaves out an entry whose later entity matches", async () => {
    let found = await with_fixture((q) =>
        matches({ entity_name: "DNA template", match: "excludes" }, q));
    assert.ok(!found.includes("ZZ01"));
});

test("the search box's document gathers every entity, not entity 1", async () => {
    let r = await query(`SELECT pg_get_viewdef('doc'::regclass) AS def`);
    assert.doesNotMatch(r.rows[0].def, /\.id\s*=\s*'1'/);
    assert.match(r.rows[0].def, /string_agg\(DISTINCT en\.pdbx_description/);
});

async function with_types(types, work) {
    return with_fixture(async (q) => {
        await q(`INSERT INTO entry (id) VALUES ('ZZ03')`);
        for (const [i, type] of types.entries()) {
            await q(`INSERT INTO entity (id, entry_id, type) VALUES ($1, 'ZZ03', 'polymer')`,
                    [String(i + 1)]);
            await q(`INSERT INTO entity_poly (entity_id, entry_id, type) VALUES ($1, 'ZZ03', $2)`,
                    [String(i + 1), type]);
        }
        return work(q);
    });
}

async function polymer_type_of(types) {
    let select = COLUMNS.find((c) => c.key === "polymer_type").select;
    return with_types(types, async (q) =>
        (await q(`SELECT ${select} AS v FROM entry e WHERE e.id = 'ZZ03'`)).rows[0].v);
}

const RNA = "polyribonucleotide";
const DNA = "polydeoxyribonucleotide";
const HYBRID = "polydeoxyribonucleotide/polyribonucleotide hybrid";
const PROTEIN = "polypeptide(L)";

const type_cases = [
    [[RNA],                    "RNA"],
    [[DNA],                    "DNA"],
    [[DNA, DNA],               "DNA"],
    [[DNA, RNA],               "DNA/RNA"],
    [[HYBRID],                 "DNA/RNA"],
    [[PROTEIN, RNA],           "Protein/RNA"],
    [[PROTEIN, DNA],           "Protein/DNA"],
    [[PROTEIN, DNA, RNA],      "Protein/DNA/RNA"],
    [[PROTEIN, HYBRID],        "Protein/DNA/RNA"],
    [["polypeptide(D)", DNA],  "Protein/DNA"],
    [[PROTEIN],                "Protein"],
    [["polysaccharide(D)"],    "Oligosaccharide"],
    [[PROTEIN, "polysaccharide(D)"], "Protein/Oligosaccharide"],
    [["other"],                "Other"]
];

for (const [types, expected] of type_cases) {
    test(`polymer type of [${types.join(", ")}] is ${expected}`, async () => {
        assert.equal(await polymer_type_of(types), expected);
    });
}

test("the polymer type filter offers every value the column can produce", () => {
    let offered = FILTERS.find((f) => f.key === "polymer_type").options.map((o) => o.value);
    for (const [, expected] of type_cases) assert.ok(offered.includes(expected), expected);
});

test("the polymer type filter finds a DNA entry and not an RNA one", async () => {
    let [dna, rna] = await with_types([DNA], async (q) =>
        [await matches({ polymer_type: "DNA" }, q), await matches({ polymer_type: "RNA" }, q)]);
    assert.ok(dna.includes("ZZ03"));
    assert.ok(!rna.includes("ZZ03"));
});

test("an old 'Nucleic acid' link still finds DNA, RNA and DNA/RNA entries", async () => {
    for (const types of [[DNA], [RNA], [HYBRID]]) {
        let found = await with_types(types, (q) => matches({ polymer_type: "Nucleic acid" }, q));
        assert.ok(found.includes("ZZ03"), types.join());
    }
});

test("an old 'Protein/NA' link still finds every protein-nucleic acid mix", async () => {
    for (const types of [[PROTEIN, DNA], [PROTEIN, RNA], [PROTEIN, DNA, RNA]]) {
        let found = await with_types(types, (q) => matches({ polymer_type: "Protein/NA" }, q));
        assert.ok(found.includes("ZZ03"), types.join());
    }
});

test("an old link does not widen into the protein-only entries", async () => {
    let found = await with_types([PROTEIN], (q) => matches({ polymer_type: "Protein/NA" }, q));
    assert.ok(!found.includes("ZZ03"));
});

async function column_of(key, id, q) {
    let select = COLUMNS.find((c) => c.key === key).select;
    let r = await q(`SELECT ${select} AS v FROM entry e WHERE e.id = $1`, [id]);
    return r.rows[0].v;
}

test("Chains counts polymer chains, not ligands or water", async () => {
    assert.equal(await with_fixture((q) => column_of("chain_count", "ZZ01", q)), 5);
});

test("Chains counts every copy of a polymer", async () => {
    let n = await with_fixture(async (q) => {
        await q(`INSERT INTO struct_asym (id, entry_id, entity_id) VALUES ('J', 'ZZ01', '2')`);
        return column_of("chain_count", "ZZ01", q);
    });
    assert.equal(n, 6);
});

test("Chains is 0 for an entry with only ligands", async () => {
    let n = await with_fixture(async (q) => {
        await q(`DELETE FROM struct_asym WHERE entry_id = 'ZZ01' AND id IN ('A','B','C','D','E')`);
        return column_of("chain_count", "ZZ01", q);
    });
    assert.equal(n, 0);
});

test("Chains agrees with the chains entry_contents lists for polymers", async () => {
    let [n, c] = await with_fixture(async (q) =>
        [await column_of("chain_count", "ZZ01", q), await entry_contents("ZZ01", q)]);
    let polymer_chains = c.entities.filter((e) => e.type === "polymer")
                                   .reduce((sum, e) => sum + e.chains.length, 0);
    assert.equal(n, polymer_chains);
});

test("Residues counts every residue of every chain", async () => {
    assert.equal(await with_fixture((q) => column_of("residue_count", "ZZ01", q)), 6);
});

test("Residues counts both copies of a repeated chain", async () => {
    let n = await with_fixture(async (q) => {
        await q(`INSERT INTO pdbx_poly_seq_scheme (asym_id, entry_id, entity_id, seq_id, mon_id)
                 VALUES ('B', 'ZZ01', '2', 2, 'C'), ('C', 'ZZ01', '2', 2, 'C')`);
        return column_of("residue_count", "ZZ01", q);
    });
    assert.equal(n, 8);
});

test("Residues counts a position with two alternative residues once", async () => {
    let n = await with_fixture(async (q) => {
        await q(`INSERT INTO pdbx_poly_seq_scheme (asym_id, entry_id, entity_id, seq_id,
                                                   mon_id, hetero)
                 VALUES ('A', 'ZZ01', '1', 2, 'ARG', 'y')`);
        return column_of("residue_count", "ZZ01", q);
    });
    assert.equal(n, 6);
});

test("Residues does not read entity_poly_seq, which counts each entity once", async () => {
    let n = await with_fixture(async (q) => {
        await q(`INSERT INTO entity_poly_seq (entity_id, entry_id, num, mon_id)
                 VALUES ('2', 'ZZ01', 1, 'G'), ('2', 'ZZ01', 2, 'C')`);
        return column_of("residue_count", "ZZ01", q);
    });
    assert.equal(n, 6);
});

test("Nucleotides counts DNA, RNA and hybrid residues, not protein", async () => {
    assert.equal(await with_fixture((q) => column_of("nucleotide_count", "ZZ01", q)), 4);
});

test("Nucleotides counts both copies of a repeated nucleic acid chain", async () => {
    let n = await with_fixture(async (q) => {
        await q(`INSERT INTO pdbx_poly_seq_scheme (asym_id, entry_id, entity_id, seq_id, mon_id)
                 VALUES ('B', 'ZZ01', '2', 2, 'C'), ('C', 'ZZ01', '2', 2, 'C')`);
        return column_of("nucleotide_count", "ZZ01", q);
    });
    assert.equal(n, 6);
});

test("Nucleotides counts a position with two alternative residues once", async () => {
    let n = await with_fixture(async (q) => {
        await q(`INSERT INTO pdbx_poly_seq_scheme (asym_id, entry_id, entity_id, seq_id,
                                                   mon_id, hetero)
                 VALUES ('D', 'ZZ01', '3', 1, 'DG', 'y')`);
        return column_of("nucleotide_count", "ZZ01", q);
    });
    assert.equal(n, 4);
});

test("Nucleotides is 0 for a protein-only entry, and never more than Residues", async () => {
    let [nt, res] = await with_fixture(async (q) => {
        await q(`UPDATE entity_poly SET type = 'polypeptide(L)' WHERE entry_id = 'ZZ01'`);
        return [await column_of("nucleotide_count", "ZZ01", q),
                await column_of("residue_count", "ZZ01", q)];
    });
    assert.equal(nt, 0);
    assert.ok(nt <= res);
});

test("the structure page shows Nucleotides right after Residues", () => {
    let keys = COLUMNS.map((c) => c.key);
    assert.equal(keys.indexOf("nucleotide_count"), keys.indexOf("residue_count") + 1);
});

test("works on the plain test data without a fixture", async () => {
    let c = await entry_contents("4TNA");
    assert.ok(c.entities.length >= 1);
    assert.equal(c.entities[0].kind, "RNA");
});

async function insert_atoms(q, rows) {
    for (let [asym, comp, model] of rows) {
        await q(`INSERT INTO atom_site (entry_id, label_asym_id, label_comp_id,
                                        pdbx_pdb_model_num) VALUES ('ZZ01', $1, $2, $3)`,
                [asym, comp, model]);
    }
    // As load_cif.py does once the atoms are in (migration 026).
    await q("UPDATE entry SET atom_count = atom_count_of('ZZ01') WHERE id = 'ZZ01'");
}

test("Atoms counts model 1 only, not every NMR model", async () => {
    let n = await with_fixture(async (q) => {
        await insert_atoms(q, [["B", "G", 1], ["B", "G", 1], ["B", "G", 2], ["B", "G", 2]]);
        return column_of("atom_count", "ZZ01", q);
    });
    assert.equal(n, 2);
});

test("Atoms leaves out water but keeps a ligand", async () => {
    let n = await with_fixture(async (q) => {
        await insert_atoms(q, [["D", "DA", 1], ["F", "MG", 1], ["I", "HOH", 1], ["I", "HOH", 1]]);
        return column_of("atom_count", "ZZ01", q);
    });
    assert.equal(n, 2);
});

test("Atoms is 0 for an entry with no coordinates", async () => {
    assert.equal(await with_fixture((q) => column_of("atom_count", "ZZ01", q)), 0);
});

test("Atoms is the stored count, not counted from the atoms on each visit (18.23)", async () => {
    // Counting a ribosome's atoms read 7,431 disk blocks of a 105 GB table: 58 s on a cold page.
    let n = await with_fixture(async (q) => {
        await q(`INSERT INTO atom_site (entry_id, label_asym_id, label_comp_id, pdbx_pdb_model_num)
                 VALUES ('ZZ01', 'B', 'G', 1)`);
        await q("UPDATE entry SET atom_count = 7 WHERE id = 'ZZ01'");
        return column_of("atom_count", "ZZ01", q);
    });
    assert.equal(n, 7);
});

async function with_residues(rows, work) {
    return with_fixture(async (q) => {
        await q(`INSERT INTO chem_comp (id, mon_nstd_flag) VALUES ('MSE', 'n'), ('PSU', 'n')
                 ON CONFLICT (id) DO NOTHING`);
        for (let [entity, num, code] of rows) {
            await q(`INSERT INTO entity_poly_seq (entity_id, entry_id, num, mon_id)
                     VALUES ($1, 'ZZ01', $2, $3)`, [entity, num, code]);
        }
        return work(q);
    });
}

async function stored_flag(q) {
    let r = await q(`SELECT EXISTS (
        SELECT 1 FROM entity_poly_seq eps
        JOIN entity_poly ep ON ep.entry_id = eps.entry_id AND ep.entity_id = eps.entity_id
        JOIN chem_comp cc ON cc.id = eps.mon_id
        WHERE eps.entry_id = 'ZZ01' AND ep.type ILIKE '%nucleotide%'
          AND cc.mon_nstd_flag = 'n') AS v`);
    return r.rows[0].v;
}

test("a modified protein residue does not flag the entry", async () => {
    let v = await with_residues([["1", 1, "MSE"]], stored_flag);
    assert.equal(v, false);
});

test("a modified RNA residue flags the entry", async () => {
    let v = await with_residues([["1", 1, "MSE"], ["2", 1, "PSU"]], stored_flag);
    assert.equal(v, true);
});

test("the residue list shows nucleotide modifications, not protein ones", async () => {
    let v = await with_residues([["1", 1, "MSE"], ["2", 1, "PSU"]], async (q) => {
        await q(`REFRESH MATERIALIZED VIEW doc`);   // the list is stored there
        return column_of("nonstandard_residue", "ZZ01", q);
    });
    assert.equal(v, "PSU");
});

test("the residue filter does not find an entry by a protein modification", async () => {
    let [mse, psu] = await with_residues([["1", 1, "MSE"], ["2", 1, "PSU"]], async (q) => {
        await q(`REFRESH MATERIALIZED VIEW doc`);   // the filter reads the codes there
        return [await matches({ nonstandard_residue: "MSE" }, q),
                await matches({ nonstandard_residue: "PSU" }, q)];
    });
    assert.ok(!mse.includes("ZZ01"));
    assert.ok(psu.includes("ZZ01"));
});

async function organism_of(rows) {
    return with_fixture(async (q) => {
        for (let [entity, name] of rows) {
            await q(`INSERT INTO entity_src_gen (entity_id, entry_id, pdbx_gene_src_scientific_name)
                     VALUES ($1, 'ZZ01', $2)`, [entity, name]);
        }
        return column_of("source_organism", "ZZ01", q);
    });
}

test("the organism shows when only a later entity records it", async () => {
    assert.equal(await organism_of([["2", "Bean pod mottle virus"]]), "Bean pod mottle virus");
});

test("every organism shows, in entity order", async () => {
    let v = await organism_of([["10", "Homo sapiens"], ["2", "Escherichia coli"],
                               ["3", "Thermus aquaticus"]]);
    assert.equal(v, "Escherichia coli; Thermus aquaticus; Homo sapiens");
});

test("an organism spelt in two cases shows once, not in capitals", async () => {
    let v = await organism_of([["1", "ESCHERICHIA COLI"], ["2", "Escherichia coli"]]);
    assert.equal(v, "Escherichia coli");
});

test("no organism is blank in the data and 'Not recorded' on the page", async () => {
    let v = await organism_of([]);
    assert.equal(v, "");
    let row = detail_rows({ source_organism: v }, "card")
        .find((r) => r.label === "Source organism");
    assert.equal(row.value, "Not recorded");
});

test("a capitals-only organism reads in species case on the card, as stored in the data", async () => {
    let v = await organism_of([["1", "SACCHAROMYCES CEREVISIAE"], ["2", "HEPATITIS C VIRUS"]]);
    assert.equal(v, "SACCHAROMYCES CEREVISIAE; HEPATITIS C VIRUS");
    let row = detail_rows({ source_organism: v }, "card")
        .find((r) => r.label === "Source organism");
    assert.equal(row.value, "Saccharomyces cerevisiae; HEPATITIS C VIRUS");
});

test("a card row names its column and says whether it answers the search", () => {
    let rows = detail_rows({ title: "T", expression_host: "Escherichia coli" }, "card", ["expression_host"]);
    assert.deepEqual(rows.find((r) => r.key === "title"),
                     { key: "title", label: "Title", value: "T", searched: false });
    assert.equal(rows.find((r) => r.key === "expression_host").searched, true);
});

const YEAST_AND_THERMUS = [["nat", "1", 1, "Saccharomyces cerevisiae", 4932],
                           ["gen", "2", 1, "Thermus aquaticus", 271, "Escherichia coli", 562]];
const finds = (params, rows = YEAST_AND_THERMUS) =>
    with_sources(rows, async (q) => (await matches(params, q)).includes("ZZ02"));

test("the organism filter finds natural and synthetic sources, not only expressed", async () => {
    assert.equal(await finds({ source_organism: "cerevisiae" }), true);
    assert.equal(await finds({ source_organism: "Homo" }, [["syn", "1", 1, "Homo sapiens", 9606]]), true);
    assert.equal(await finds({ source_organism: "aquaticus" }), true);
});

test("the expression host is its own filter and does not answer the organism one", async () => {
    assert.equal(await finds({ source_organism: "Escherichia" }), false);
    assert.equal(await finds({ expression_host: "Escherichia" }), true);
    assert.equal(await finds({ expression_host: "Saccharomyces" }), false);
});

test("the taxonomy ID is matched exactly, and junk matches nothing", async () => {
    assert.equal(await finds({ taxonomy_id: "4932" }), true);
    assert.equal(await finds({ taxonomy_id: "493" }), false);
    assert.equal(await finds({ taxonomy_id: "562" }), false);
    assert.equal(await finds({ taxonomy_id: "abc" }), false);
    assert.equal(await finds({ taxonomy_id: "99999999999" }), false);
});

test("Obtained matches any kind the entry has", async () => {
    assert.equal(await finds({ source_kind: ["Natural"] }), true);
    assert.equal(await finds({ source_kind: ["Expressed"] }), true);
    assert.equal(await finds({ source_kind: ["Synthetic"] }), false);
    assert.equal(await finds({ source_kind: ["Synthetic", "Natural"] }), true);
});

test("Obtained 'Not recorded' finds an entry with a polymer that has no source", async () => {
    assert.equal(await finds({ source_kind: ["Not recorded"] }, [["nat", "1", 1, "Homo sapiens", 9606]]), true);
    assert.equal(await finds({ source_kind: ["Not recorded"] }), false);
});

test("the search box finds an organism held only as a natural source", async () => {
    let found = await with_sources([["nat", "1", 1, "Saccharomyces cerevisiae", 4932]], async (q) => {
        await q("REFRESH MATERIALIZED VIEW doc");
        return (await matches({ q: "cerevisiae" }, q)).includes("ZZ02");
    });
    assert.equal(found, true);
});

test("the Source organism row lists every kind, and the card columns say why a filter matched", async () => {
    let v = await with_sources(YEAST_AND_THERMUS, async (q) => ({
        organism: await column_of("source_organism", "ZZ02", q),
        kind:     await column_of("source_kind", "ZZ02", q),
        host:     await column_of("expression_host", "ZZ02", q),
        taxa:     await column_of("source_taxonomy", "ZZ02", q)
    }));
    assert.deepEqual(v, { organism: "Saccharomyces cerevisiae; Thermus aquaticus",
                          kind: "Natural, Expressed", host: "Escherichia coli", taxa: "271, 4932" });
});

test("each new filter puts its own row on the card", () => {
    assert.deepEqual(columns_answering({ taxonomy_id: "4932", source_kind: ["Natural"],
                                         expression_host: "coli" }).sort(),
                     ["expression_host", "source_kind", "source_taxonomy"]);
});

async function with_resolution(refine, reflns, work) {
    return with_fixture(async (q) => {
        if (refine !== null) await q(`INSERT INTO refine (entry_id, pdbx_refine_id, ls_d_res_high)
                                      VALUES ('ZZ01', 'X-RAY DIFFRACTION', $1)`, [refine]);
        if (reflns !== null) await q(`INSERT INTO reflns (entry_id, d_resolution_high)
                                      VALUES ('ZZ01', $1)`, [reflns]);
        return work(q);
    });
}

async function resolution_of(q) {
    let join = SORTS.find((s) => s.key === "resolution_asc").join;
    let select = COLUMNS.find((c) => c.key === "resolution").select;
    return (await q(`SELECT ${select} AS v FROM entry e ${join} WHERE e.id = 'ZZ01'`)).rows[0].v;
}

test("Resolution is refine's when both tables record one", async () => {
    let v = await with_resolution(3.75, 2.91, resolution_of);
    assert.equal(v, 3.75);
});

test("Resolution comes from refine when reflns has none, as in EM entries", async () => {
    let v = await with_resolution(3.2, null, resolution_of);
    assert.equal(Number(v.toFixed(2)), 3.2);
});

test("Resolution falls back to reflns when refine has none", async () => {
    let v = await with_resolution(null, 2.5, resolution_of);
    assert.equal(v, 2.5);
});

test("the resolution sort orders by the same value the card shows", async () => {
    let sort = SORTS.find((s) => s.key === "resolution_asc");
    let first = await with_resolution(0.1, 9.9, async (q) =>
        (await q(`SELECT e.id FROM entry e ${sort.join}
                  ORDER BY ${sort.sql}, e.id LIMIT 1`)).rows[0].id);
    assert.equal(first, "ZZ01");
});

// 7JY2: the neutron row comes first in the file, the X-ray row second (migration 033).
async function joint_xray_neutron(work) {
    return with_fixture(async (q) => {
        await q(`INSERT INTO exptl (entry_id, method, ordinal) VALUES
                 ('ZZ01', 'NEUTRON DIFFRACTION', 1), ('ZZ01', 'X-RAY DIFFRACTION', 2)`);
        await q(`INSERT INTO refine (entry_id, ordinal, pdbx_refine_id, ls_d_res_high, ls_r_factor_r_work) VALUES
                 ('ZZ01', 1, 'NEUTRON DIFFRACTION', 1.5, 0.277), ('ZZ01', 2, 'X-RAY DIFFRACTION', 1.0, 0.1563)`);
        await q(`INSERT INTO reflns (entry_id, ordinal, d_resolution_high) VALUES ('ZZ01', 1, 1.5), ('ZZ01', 2, 1.0)`);
        return work(q);
    });
}

async function finds_zz01(q, params) {
    return (await matches(params, q)).includes("ZZ01");
}

test("a joint X-ray and neutron entry keeps the first row on the card", async () => {
    let v = await joint_xray_neutron(async (q) => ({
        resolution: await resolution_of(q),
        r_work: Number(await column_of("r_work", "ZZ01", q))
    }));
    assert.deepEqual(v, { resolution: 1.5, r_work: 0.277 });
});

test("each method's band and range read that method's own refine row", async () => {
    let v = await joint_xray_neutron(async (q) => ({
        xray_under_1_5: await finds_zz01(q, { experimental_method: "X-RAY DIFFRACTION:under 1.5" }),
        xray_1_5_to_2: await finds_zz01(q, { experimental_method: "X-RAY DIFFRACTION:1.5-2" }),
        xray_max_1_2: await finds_zz01(q, { xray_resolution_max: "1.2" }),
        xray_min_1_2: await finds_zz01(q, { xray_resolution_min: "1.2" })
    }));
    assert.deepEqual(v, { xray_under_1_5: true, xray_1_5_to_2: false, xray_max_1_2: true, xray_min_1_2: false });
});

// Michaela, Dec 16 (3QBA, 7UCR): like RCSB, the general range counts either method's value,
// and both ends must hold for the same value.
test("the general resolution range counts either value of a joint entry", async () => {
    let v = await joint_xray_neutron(async (q) => ({
        max_1_2: await finds_zz01(q, { resolution_max: "1.2" }),
        min_1_2: await finds_zz01(q, { resolution_min: "1.2" }),
        min_1_6: await finds_zz01(q, { resolution_min: "1.6" }),
        both_0_9_to_1_1: await finds_zz01(q, { resolution_min: "0.9", resolution_max: "1.1" }),
        neither_1_2_to_1_4: await finds_zz01(q, { resolution_min: "1.2", resolution_max: "1.4" }),
        not_max_1_2: await finds_zz01(q, { not_resolution_max: "1.2" })
    }));
    assert.deepEqual(v, { max_1_2: true, min_1_2: true, min_1_6: false,
                          both_0_9_to_1_1: true, neither_1_2_to_1_4: false, not_max_1_2: false });
});

async function with_citations(work) {
    return with_fixture(async (q) => {
        await q(`INSERT INTO citation (id, entry_id, title, journal_abbrev, journal_volume,
                                       page_first, page_last, year,
                                       pdbx_database_id_doi, pdbx_database_id_pubmed) VALUES
                 ('10', 'ZZ01', 'Later work', 'Nature', NULL, NULL, NULL, 2005, NULL, NULL),
                 ('1', 'ZZ01', E'Manganese\n  binding sites', 'J.Mol.Biol.', '262', '1', '12',
                  1996, '10.1006/jmbi.1996.0408', 8893856),
                 ('primary', 'ZZ01', 'The structure', 'Nucleic Acids Res.', '28', '1969', NULL,
                  2000, NULL, 10756198)`);
        await q(`INSERT INTO citation_author (entry_id, citation_id, name, ordinal) VALUES
                 ('ZZ01', 'primary', 'Second, B.', 2), ('ZZ01', 'primary', 'First, A.', 1),
                 ('ZZ01', '1', 'Other, C.', 1)`);
        return work(q);
    });
}

test("only the primary citation is given, not the related papers", async () => {
    let c = await with_citations((q) => entry_citation("zz01", q));
    assert.equal(c.title, "The structure");
    assert.equal(c.journal, "Nucleic Acids Res.");
});

test("the primary citation's authors keep their order, not the related paper's", async () => {
    let c = await with_citations((q) => entry_citation("ZZ01", q));
    assert.deepEqual(c.authors, [{ family: "First", given: "A." }, { family: "Second", given: "B." }]);
});

test("an entry with no checked reference has the PDB's citation, marked as such", async () => {
    let c = await with_citations((q) => entry_citation("ZZ01", q));
    assert.equal(c.source, "pdb");
    assert.equal(c.journal_abbrev, "Nucleic Acids Res.");
    assert.equal(c.abstract, null);
});

test("an entry in citations.json has the checked reference, not the PDB's copy", async () => {
    let c = await entry_citation("1dn8");
    assert.equal(c.source, "reference");
    assert.ok(c.authors.every((a) => a.family || a.name), "authors are names, not strings");
    assert.ok(c.journal && c.year && c.doi, "journal, year and DOI filled in");
    assert.equal(c.doi_url, "https://doi.org/" + c.doi);
});

test("a PMID of -1 is the PDB's way of saying none", async () => {
    let c = await with_fixture(async (q) => {
        await q(`INSERT INTO citation (id, entry_id, title, pdbx_database_id_pubmed) VALUES ('primary', 'ZZ01', 'T', -1)`);
        return entry_citation("ZZ01", q);
    });
    assert.equal(c.pubmed, null);
    assert.equal(c.pubmed_url, null);
});

test("the primary citation carries its pages and working links", async () => {
    let c = await with_citations((q) => entry_citation("ZZ01", q));
    assert.equal(c.pages, "1969");
    assert.equal(c.doi_url, null);
    assert.equal(c.pubmed_url, "https://pubmed.ncbi.nlm.nih.gov/10756198/");
});

test("an HTML code in a title is shown as its symbol", async () => {
    let c = await with_fixture(async (q) => {
        await q(`INSERT INTO citation (id, entry_id, title) VALUES
                 ('primary', 'ZZ01', E'&#65279;Tautomeric G&#8226;U pairs in\n  ORC&#183;DNA')`);
        return entry_citation("ZZ01", q);
    });
    assert.equal(c.title, "Tautomeric G•U pairs in ORC·DNA");
});

test("an entry with no citation has none", async () => {
    assert.equal(await with_fixture((q) => entry_citation("ZZ01", q)), null);
});

test("the search document holds modified nucleotides, not protein ones", async () => {
    let row = await with_residues([["1", 1, "MSE"], ["2", 1, "PSU"]], async (q) => {
        await q(`REFRESH MATERIALIZED VIEW doc`);
        return (await q(`SELECT residues, residue_codes FROM doc WHERE id = 'ZZ01'`)).rows[0];
    });
    assert.match(row.residues, /^PSU\b/);
    assert.doesNotMatch(row.residues, /MSE/);
    assert.equal(row.residue_codes, "PSU");
});

test("the box and the residue filter agree on a protein modification", async () => {
    let [box, filter] = await with_residues([["1", 1, "MSE"]], async (q) => {
        await q(`REFRESH MATERIALIZED VIEW doc`);
        return [await matches({ q: "MSE" }, q), await matches({ nonstandard_residue: "MSE" }, q)];
    });
    assert.equal(box.includes("ZZ01"), filter.includes("ZZ01"));
    assert.ok(!box.includes("ZZ01"));
});

async function with_molecules(work) {
    return with_fixture(async (q) => {
        await q(`INSERT INTO entry (id) VALUES ('ZZ02')`);
        await q(`INSERT INTO entity (id, entry_id, type, pdbx_description) VALUES
                 ('1', 'ZZ02', 'polymer', 'SRP RNA'), ('2', 'ZZ02', 'polymer', 'SRP19'),
                 ('3', 'ZZ02', 'non-polymer', 'MAGNESIUM ION'), ('4', 'ZZ02', 'water', 'water')`);
        await q(`INSERT INTO entity_poly (entity_id, entry_id, type, pdbx_seq_one_letter_code_can) VALUES
                 ('1', 'ZZ02', 'polyribonucleotide', 'GCAGU'), ('2', 'ZZ02', 'polypeptide(L)', 'MK')`);
        await q(`INSERT INTO pdbx_entity_nonpoly (entity_id, entry_id, name, comp_id)
                 VALUES ('3', 'ZZ02', 'MAGNESIUM ION', 'MG')`);
        await q(`INSERT INTO struct_asym (id, entry_id, entity_id) VALUES
                 ('A', 'ZZ02', '1'), ('B', 'ZZ02', '2'), ('C', 'ZZ02', '3'), ('D', 'ZZ02', '3'),
                 ('E', 'ZZ02', '4')`);
        await q(`INSERT INTO pdbx_poly_seq_scheme (asym_id, entry_id, entity_id, seq_id, mon_id,
                                                   pdb_seq_num, auth_mon_id, pdb_strand_id) VALUES
                 ('A', 'ZZ02', '1', 1, 'G', 112, 'G',  'B'),
                 ('A', 'ZZ02', '1', 2, 'C', 113, 'C',  'B'),
                 ('A', 'ZZ02', '1', 3, 'A', 114, NULL, 'B'),
                 ('A', 'ZZ02', '1', 4, 'G', 115, NULL, 'B'),
                 ('A', 'ZZ02', '1', 5, 'U', 116, 'U',  'B'),
                 ('A', 'ZZ02', '1', 5, 'C', 116, 'C',  'B'),
                 ('B', 'ZZ02', '2', 1, 'MET', 1, 'MET', 'A'),
                 ('B', 'ZZ02', '2', 2, 'LYS', 2, 'LYS', 'A')`);
        return work(q);
    });
}

test("each chain says how much of it is modelled and where", async () => {
    let c = await with_molecules((q) => entry_contents("ZZ02", q));
    let rna = c.entities.find((e) => e.id === "1").chains[0];
    assert.equal(rna.auth, "B");
    assert.equal(rna.total, 5);
    assert.equal(rna.modelled, 3);
    assert.equal(rna.first, "112");
    assert.equal(rna.last, "116");
    assert.deepEqual(rna.missing, [{ from: "114", from_mon: "A", to: "115", to_mon: "G", count: 2, seq: 3 }]);
});

test("missing residues group into runs of consecutive positions", () => {
    let runs = missing_runs([{ seq: 1, num: "1", mon: "U" }, { seq: 5, num: "5", mon: "A" },
                             { seq: 6, num: "6", mon: "G" }, { seq: 7, num: "7", mon: "C" }]);
    assert.deepEqual(runs.map((r) => [r.from, r.to, r.count]), [["1", "1", 1], ["5", "7", 3]]);
});

test("the Molecules table lists nucleic acids first and leaves out water", async () => {
    let m = await with_molecules(async (q) => molecule_groups(await entry_contents("ZZ02", q)));
    assert.deepEqual(m.groups.map((g) => g.title), ["RNA", "Protein", "Ions"]);
    assert.equal(m.summary, "1 RNA · 1 protein · 1 ion");
});

test("a polymer row reads the way 1L9A's does", async () => {
    let m = await with_molecules(async (q) => molecule_groups(await entry_contents("ZZ02", q)));
    assert.deepEqual(m.groups[0].rows[0], {
        entity_id: "1", name: "SRP RNA", length: "5 nt",
        chains: [{ name: "B", title: "label id A" }],
        modelled: "3 / 5", missing: "A114, G115", numbering: "112–116",
        missing_at: [{ chain: null, runs: [{ text: "A114, G115", at: "A 3" }], more: 0 }],
        links: [],
        sequence: { lines: [{ start: 1, runs: [{ text: "GCAGU", mark: null, title: null }] }],
                    length: 5, modified: false, unmodelled: false }
    });
    assert.equal(m.groups[1].rows[0].length, "2 aa");
});

test("a ligand row gives its code and how many copies", async () => {
    let m = await with_molecules(async (q) => molecule_groups(await entry_contents("ZZ02", q)));
    assert.deepEqual(m.groups[2].rows, [{ code: "MG", name: "MAGNESIUM ION", count: 2,
                                               url: "https://www.rcsb.org/ligand/MG" }]);
});

async function with_refs(refs, organisms, work) {
    return with_molecules(async (q) => {
        for (let [i, [entity, db, code, acc]] of refs.entries())
            await q(`INSERT INTO struct_ref (id, entry_id, entity_id, db_name, db_code, pdbx_db_accession)
                     VALUES ($1, 'ZZ02', $2, $3, $4, $5)`, [String(i + 1), entity, db, code, acc]);
        for (let [entity, name] of organisms)
            await q(`INSERT INTO entity_src_gen (entry_id, entity_id, pdbx_gene_src_scientific_name)
                     VALUES ('ZZ02', $1, $2)`, [entity, name]);
        return molecule_groups(await entry_contents("ZZ02", q));
    });
}

test("each database links to its own site, UniProt by accession", async () => {
    let m = await with_refs([["1", "GB", "X04248", "X04248"], ["2", "UNP", "SRP19_METJA", "Q58440"]],
                            [], async (m) => m);
    assert.deepEqual(m.groups[0].rows[0].links,
                     [{ text: "GenBank X04248", url: "https://www.ncbi.nlm.nih.gov/nuccore/X04248" }]);
    assert.deepEqual(m.groups[1].rows[0].links,
                     [{ text: "UniProt Q58440", url: "https://www.uniprot.org/uniprotkb/Q58440" }]);
});

test("a molecule's own PDB entry is not offered as a link", async () => {
    let m = await with_refs([["1", "PDB", "ZZ02", "ZZ02"], ["1", "PDB", "4U53", "4U53"]],
                            [], async (m) => m);
    assert.deepEqual(m.groups[0].rows[0].links.map((l) => l.text), ["PDB 4U53"]);
});

test("every reference is listed, and an unknown database is plain text", async () => {
    let m = await with_refs([["1", "TPG", "BK006945", "BK006945.2"], ["1", "GB", "U53879", "U53879.1"],
                             ["2", "NOR", "NOR00669", "NOR00669"]], [], async (m) => m);
    assert.equal(m.groups[0].rows[0].links.length, 2);
    assert.equal(m.groups[1].rows[0].links[0].url, null);
});

async function with_sources(rows, work = async (q) => molecule_groups(await entry_contents("ZZ02", q))) {
    return with_molecules(async (q) => {
        for (let [table, entity, src, org, taxid, host, host_taxid, beg, end] of rows) {
            if (table === "gen")
                await q(`INSERT INTO entity_src_gen (entry_id, entity_id, pdbx_src_id,
                             pdbx_gene_src_scientific_name, pdbx_gene_src_ncbi_taxonomy_id,
                             pdbx_host_org_scientific_name, pdbx_host_org_ncbi_taxonomy_id,
                             pdbx_beg_seq_num, pdbx_end_seq_num)
                         VALUES ('ZZ02', $1, $2, $3, $4, $5, $6, $7, $8)`,
                        [entity, src, org, taxid, host ?? null, host_taxid ?? null, beg ?? null, end ?? null]);
            else if (table === "nat")
                await q(`INSERT INTO entity_src_nat (entry_id, entity_id, pdbx_src_id,
                             pdbx_organism_scientific, pdbx_ncbi_taxonomy_id)
                         VALUES ('ZZ02', $1, $2, $3, $4)`, [entity, src, org, taxid]);
            else
                await q(`INSERT INTO pdbx_entity_src_syn (entry_id, entity_id, pdbx_src_id,
                             organism_scientific, ncbi_taxonomy_id)
                         VALUES ('ZZ02', $1, $2, $3, $4)`, [entity, src, org, taxid]);
        }
        return work(q);
    });
}

const text = (o) => (o ? o.name + (o.common ? ` (${o.common})` : "") : "—");
const flat = (r) => [r.kind,
    r.segments.map((g) => [g.range, text(g.organism), g.taxon?.id].filter(Boolean).join(" ")).join("; "),
    r.host ? `${text(r.host.organism)} ${r.host.taxon?.id ?? ""}`.trim() : "—",
    r.segments.map((g) => g.notes ?? "").join(";")].join(" | ");

test("a natural tRNA and an expressed protein are two rows with their own columns (1OB5)", async () => {
    let m = await with_sources([["nat", "1", 1, "SACCHAROMYCES CEREVISIAE", 4932],
                                ["gen", "2", 1, "Thermus aquaticus", 271, "Escherichia coli", 562]]);
    assert.deepEqual(m.sources.rows.map(flat), [
        "Natural | Saccharomyces cerevisiae 4932 | — | ",
        "Expressed | Thermus aquaticus 271 | Escherichia coli 562 | "]);
    assert.deepEqual(m.sources.rows[0].molecules, [{ name: "SRP RNA", chains: ["B"] }]);
    assert.equal(m.sources.notes, false);
});

test("the legend says what each word means", async () => {
    let m = await with_sources([]);
    assert.deepEqual(m.sources.legend.map((l) => l.kind), ["Natural", "Expressed", "Synthetic"]);
});

test("organisms are italic and taxon IDs link to NCBI Taxonomy", async () => {
    let m = await with_sources([["nat", "1", 1, "Saccharomyces cerevisiae", 4932]]);
    let seg = m.sources.rows[0].segments[0];
    assert.equal(seg.organism.italic, true);
    assert.equal(seg.taxon.url, "https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=4932");
});

test("a host that is the source organism itself is not repeated", async () => {
    let m = await with_sources([["gen", "2", 1, "Bacillus halodurans", 86665, "Bacillus halodurans", 86665]]);
    assert.equal(flat(m.sources.rows[1]), "Expressed | Bacillus halodurans 86665 | — | ");
});

test("molecules with the same source share a row", async () => {
    let m = await with_sources([["syn", "1", 1, "synthetic construct", 32630],
                                ["syn", "2", 1, "synthetic construct", 32630]]);
    assert.equal(m.sources.rows.length, 1);
    assert.deepEqual(m.sources.rows[0].molecules.map((x) => x.name), ["SRP RNA", "SRP19"]);
    assert.equal(m.sources.rows[0].listed, true);
    assert.equal(flat(m.sources.rows[0]), "Synthetic | synthetic construct 32630 | — | ");
});

test("a synthetic molecule names the organism its sequence comes from", async () => {
    let m = await with_sources([["syn", "1", 1, "HOMO SAPIENS", 9606], ["syn", "2", 1, null, null]]);
    assert.deepEqual(m.sources.rows.map(flat), ["Synthetic | Homo sapiens 9606 | — | ",
                                                "Synthetic | — | — | "]);
});

test("a chimera is one row per segment, with the range and one host (3WFR)", async () => {
    let m = await with_sources([
        ["gen", "2", 1, "synthetic construct", 32630, "Escherichia coli", 562, 1, 15],
        ["gen", "2", 2, "Aquifex aeolicus (strain VF5)", 224324, "Escherichia coli", 562, 16, 453]]);
    assert.equal(flat(m.sources.rows[1]),
        "Expressed | 1–15 synthetic construct 32630; 16–453 Aquifex aeolicus (strain VF5) 224324 | Escherichia coli 562 | ;");
});

test("a polymer without a source row is 'Not recorded', and ligands are not listed", async () => {
    let m = await with_sources([]);
    assert.equal(m.sources.rows.length, 1);
    assert.equal(flat(m.sources.rows[0]), "Not recorded | — | — | ");
    assert.equal(m.sources.rows[0].molecules.length, 2);
});

test("notes come from the file, without repeating the organism or tagging a linker", () => {
    let entity = (segments) => ({ type: "polymer", description: "p", chains: [{ label: "A" }],
                                  source: { kind: "Expressed", segments, host: null } });
    let s = source_section([entity([
        { organism: "synthetic construct", taxid: 32630, strain: "VF5", gene: "pcnB2" },
        { organism: "Aquifex aeolicus (strain VF5)", taxid: 224324, strain: "VF5", gene: "pcnB2" },
        { organism: "Trypanosoma brucei", taxid: 5702, strain: "Lister strain 427", details: "procyclic" }])]);
    assert.deepEqual(s.rows[0].segments.map((g) => g.notes),
                     [null, "gene pcnB2", "Lister strain 427; procyclic"]);
    assert.equal(s.notes, true);
});

test("past SOURCE_LISTED molecules a row folds behind a count", () => {
    let polymers = Array.from({ length: SOURCE_LISTED + 1 }, (_, i) => ({
        type: "polymer", description: `uS${i}`, chains: [{ label: String(i) }, { label: `${i}x` }],
        source: { kind: "Natural", segments: [{ organism: "Thermus thermophilus", taxid: 274 }], host: null } }));
    let row = source_section(polymers).rows[0];
    assert.equal(row.listed, false);
    assert.equal(row.chain_count, 2 * (SOURCE_LISTED + 1));
});

test("the Molecules table no longer carries a source line", async () => {
    let m = await with_sources([["nat", "1", 1, "Saccharomyces cerevisiae", 4932]]);
    assert.equal(m.groups[0].rows[0].source, undefined);
});

test("capitals become species case, but a strain keeps its own", () => {
    assert.equal(species_case("SACCHAROMYCES CEREVISIAE (STRAIN ATCC 204508 / S288C)"),
                 "Saccharomyces cerevisiae (STRAIN ATCC 204508 / S288C)");
    assert.equal(species_case("Escherichia coli K-12"), "Escherichia coli K-12");
    assert.equal(species_case("HIV-1"), "HIV-1");
    assert.equal(species_case("THERMUS THERMOPHILUS HB8"), "Thermus thermophilus HB8");
    assert.equal(species_case("HEPATITIS C VIRUS"), "HEPATITIS C VIRUS");
});

test("a long gap reads as a range, and many gaps are cut short", () => {
    let entity = (missing) => ({ entities: [{ kind: "RNA", type: "polymer", description: "r",
        length: 50, chains: [{ label: "A", auth: "A", total: 50, modelled: 40,
                               first: "1", last: "50", missing }] }] });
    let gap = (from, to) => ({ from: String(from), from_mon: "A", to: String(to), to_mon: "U",
                               count: to - from + 1 });
    let row = (missing) => molecule_groups(entity(missing)).groups[0].rows[0];

    assert.equal(row([gap(10, 20)]).missing, "10–20 (11)");
    assert.deepEqual(row([{ ...gap(10, 20), seq: 10 }]).missing_at,
                     [{ chain: null, runs: [{ text: "10–20 (11)", at: "A 10" }], more: 0 }]);
    assert.equal(row([1, 3, 5, 7, 9, 11].map((n) => ({ ...gap(n, n), seq: n }))).missing_at[0].more, 2);
    assert.equal(row([1, 3, 5, 7, 9, 11].map((n) => gap(n, n))).missing,
                 "A1, A3, A5, A7, + 2 more gaps");
});

test("proteins always start folded; RNA folds only past five, DNA never (10.16)", () => {
    let many = (kind, n) => ({ entities: Array.from({ length: n }, (_, i) => ({
        kind, type: "polymer", description: `${kind}${i}`, length: 10, chains: [] })) });
    let folded = (kind, n) => molecule_groups(many(kind, n)).groups[0].folded;
    assert.equal(folded("Protein", 1), true);
    assert.equal(folded("RNA", FOLD_RNA), false);
    assert.equal(folded("RNA", FOLD_RNA + 1), true);
    assert.equal(folded("DNA", 20), false);
});

async function with_modified(work) {
    return with_molecules(async (q) => {
        await q(`INSERT INTO chem_comp (id, name, mon_nstd_flag) VALUES
                 ('ZZM', 'TEST MODIFIED U', 'n'), ('ZZN', 'TEST MODIFIED A', 'n'),
                 ('ZZP', 'TEST MODIFIED MET', 'n')`);
        await q(`UPDATE pdbx_poly_seq_scheme SET mon_id = 'ZZM'
                  WHERE entry_id = 'ZZ02' AND asym_id = 'A' AND seq_id IN (1, 2)`);
        await q(`UPDATE pdbx_poly_seq_scheme SET mon_id = 'ZZM'
                  WHERE entry_id = 'ZZ02' AND asym_id = 'A' AND seq_id = 5 AND mon_id = 'U'`);
        await q(`UPDATE pdbx_poly_seq_scheme SET mon_id = 'ZZN'
                  WHERE entry_id = 'ZZ02' AND asym_id = 'A' AND seq_id = 3`);
        await q(`UPDATE pdbx_poly_seq_scheme SET mon_id = 'ZZP'
                  WHERE entry_id = 'ZZ02' AND asym_id = 'B' AND seq_id = 1`);
        return work(q);
    });
}

test("modified nucleotides are listed per code and chain, in author numbering", async () => {
    let c = await with_modified((q) => entry_contents("ZZ02", q));
    assert.deepEqual(c.modified.map((m) => [m.code, m.auth, m.positions.map((p) => p.num)]),
                     [["ZZM", "B", ["112", "113", "116"]], ["ZZN", "B", ["114"]]]);
});

test("a modification with no coordinates is marked as not modelled", async () => {
    let c = await with_modified((q) => entry_contents("ZZ02", q));
    assert.deepEqual(c.modified.find((m) => m.code === "ZZN").positions, [{ num: "114", seen: false }]);
    assert.ok(c.modified.find((m) => m.code === "ZZM").positions.every((p) => p.seen));
});

test("the modified group sits after the nucleic acids, and only when there is one", async () => {
    let m = await with_modified(async (q) => molecule_groups(await entry_contents("ZZ02", q)));
    assert.deepEqual(m.groups.map((g) => g.title), ["RNA", "Modified nucleotides", "Protein", "Ions"]);
    let row = m.groups[1].rows[0];
    assert.equal(row.url, "https://www.rcsb.org/ligand/ZZM");
    assert.deepEqual(row.chain, { name: "B", title: "label id A" });
});

test("a long list of positions shows the first few and keeps the rest", () => {
    let positions = Array.from({ length: 12 }, (_, i) => ({ num: String(i + 1), seen: true }));
    let m = molecule_groups({ entities: [], modified: [{ code: "PSU", name: "p", label: "A", auth: "A", positions }] });
    let row = m.groups[0].rows[0];
    assert.equal(row.shown.length, POSITIONS_SHOWN);
    assert.equal(row.rest.length, 12 - POSITIONS_SHOWN);
});

async function with_pairs(rows, work = (q) => entry_base_pairs("ZZ03", q)) {
    let result;
    try {
        await transaction(async (q) => {
            await q(`INSERT INTO entry (id) VALUES ('ZZ03')`);
            await q(`INSERT INTO chem_comp (id, mon_nstd_flag, parent_comp_id) VALUES ('5MC', 'n', 'C'), ('PSU', 'n', 'U')
                     ON CONFLICT (id) DO UPDATE SET parent_comp_id = EXCLUDED.parent_comp_id`);
            await insert_napair_pairs(q, "ZZ03", rows.map(([model, a1, c1, s1, a2, c2, s2, family]) =>
                ({ model, a1, s1, c1, a2, s2, c2, family })));
            result = await work(q);
            throw ROLLBACK;
        });
    } catch (err) {
        if (err !== ROLLBACK) throw err;
    }
    return result;
}

const kinds = (pairs) => pairs.map((p) => `${p.res_1}-${p.res_2} ${p.kind}`);

test("a pair with a free nucleotide is listed by its residue name and author number (18.22)", async () => {
    let pairs = await with_pairs([[1, "A", "G", 1, "A", "C", 2, "cWW"],
                                  [1, "A", "G", 3, "F", "GMP", null, "cWW"]]);
    let free = pairs.find((p) => p.label_2 === "F");

    assert.equal(free.res_2, "GMP101");
    assert.equal(free.pos_2, null);
    let rows = base_pair_section(pairs).rows;
    assert.deepEqual(rows.map((r) => r.pair), ["G1 – C2", "G3 – GMP101"]);
    assert.equal(rows[1].chain, "A / F");
});

test("a pair with a modified base is judged on its parent: G-5MC is Watson-Crick", async () => {
    let pairs = await with_pairs([[1, "B", "G", 30, "B", "5MC", 40, "cWW"],
                                  [1, "B", "A", 31, "B", "PSU", 39, "cWW"],
                                  [1, "B", "G", 4,  "B", "U", 69,   "cWW"],
                                  [1, "B", "M2G", 26, "B", "A", 44, "cWW"],
                                  [1, "B", "G", 15, "B", "C", 48,   "tWW"]]);
    assert.deepEqual(kinds(pairs), ["G4-U69 gu", "G15-C48 nc", "M2G26-A44 nc", "G30-5MC40 wc", "A31-PSU39 wc"]);
});

test("DNA pairs drop the D: DG-DC is Watson-Crick, DG-DT is a wobble", async () => {
    let pairs = await with_pairs([[1, "A", "DG", 1, "B", "DC", 12, "cWW"],
                                  [1, "A", "DA", 2, "B", "DT", 11, "cWW"],
                                  [1, "A", "DG", 3, "B", "DT", 10, "cWW"]]);
    assert.deepEqual(pairs.map((p) => p.kind), ["wc", "wc", "gu"]);
});

test("an NMR entry counts its first model only", async () => {
    let pairs = await with_pairs([[1, "A", "G", 1, "A", "C", 9, "cWW"],
                                  [2, "A", "G", 1, "A", "C", 9, "cWW"],
                                  [3, "A", "G", 1, "A", "C", 9, "cWW"]]);
    assert.equal(pairs.length, 1);
});

test("another model can be asked for, and the list of models comes with it (16.4)", async () => {
    let rows = [[1, "A", "G", 1, "A", "C", 9, "cWW"],
                [2, "A", "G", 1, "A", "C", 9, "cWW"], [2, "A", "G", 2, "A", "C", 8, "cWW"]];
    let [second, models] = await with_pairs(rows, async (q) =>
        [await entry_base_pairs("ZZ03", q, 2), await entry_pair_models("ZZ03", q)]);
    assert.deepEqual(second.map((p) => p.model), [2, 2]);
    assert.deepEqual(models, [1, 2]);
    let one = await with_pairs([rows[0]], (q) => entry_pair_models("ZZ03", q));
    assert.deepEqual(one, [], "a single model needs no picker");
});

test("each pair says where it sits, and which copy of the chain each end is", async () => {
    let pairs = await with_pairs([[1, "A", "G", 1, "A", "C", 9, "cWW"],
                                  [1, "A", "G", 2, "A", "C", 8, "cWW"]], async (q) => {
        await q(`INSERT INTO pdbx_struct_oper_list (entry_id, id, type, matrix_1_1, matrix_1_2, matrix_1_3, vector_1,
                     matrix_2_1, matrix_2_2, matrix_2_3, vector_2, matrix_3_1, matrix_3_2, matrix_3_3, vector_3)
                 VALUES ('ZZ03', '2', 'x', 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0)`);
        await q(`UPDATE ndb_base_pair_list SET struct_oper_id_2 = '2'
                  WHERE entry_id = 'ZZ03' AND label_seq_id_1 = 2`);
        return entry_base_pairs("ZZ03", q);
    });
    let where = pairs.map(({ label_1, pos_1, copy_1, label_2, pos_2, copy_2 }) =>
        ({ label_1, pos_1, copy_1, label_2, pos_2, copy_2 }));

    assert.deepEqual(where, [{ label_1: "A", pos_1: 1, copy_1: "1", label_2: "A", pos_2: 9, copy_2: "1" },
                             { label_1: "A", pos_1: 2, copy_1: "1", label_2: "A", pos_2: 8, copy_2: "2" }]);
    assert.deepEqual(Object.keys(base_pair_export("ZZ03", pairs).pairs[0]),
                     ["chain_1", "res_1", "chain_2", "res_2", "family", "kind",
                      "class", "sub_class", "napasco", "rating", "rmsd", "nearest"]);
    assert.equal(base_pairs_csv(pairs).split("\n")[0], "chain_1,res_1,chain_2,res_2,family,kind,class,sub_class,napasco,rating,rmsd,nearest");
});

test("an entry with no pairs has no section", async () => {
    assert.equal(base_pair_section(await with_pairs([])), null);
});

const pair = (c1, c2, kind, family = kind === "nc" ? "tWH" : "cWW", bases = kind === "gu" ? "GU" : "CG") =>
    ({ chain_1: c1, chain_2: c2, kind, family, bases, res_1: "G1", res_2: "C2" });

test("the bar counts four groups and the chips only the families of the Others", () => {
    let s = base_pair_section([pair("B", "B", "wc", "cWW", "AU"), pair("B", "B", "wc"), pair("B", "B", "wc"),
                               pair("B", "B", "gu"), pair("B", "B", "nc", "tSS", "AG"),
                               pair("B", "B", "nc", "cWW", "AG"), pair("B", "B", "nc", "cWW", "AC")]);
    assert.equal(s.total, 7);
    assert.deepEqual(s.bar.map((b) => [b.kind, b.label, b.n]),
                     [["au", "cWW A–U", 1], ["gc", "cWW G–C", 2], ["gu", "cWW G–U", 1], ["nc", "Others", 3]]);
    assert.deepEqual(s.families.map((f) => [f.family, f.n]), [["cWW", 2], ["tSS", 1]]);
    assert.ok(s.families.every((f) => !("mismatch" in f)));
    assert.equal(s.families[1].name, "trans sugar / sugar");
    assert.equal(s.families.reduce((n, f) => n + f.n, 0), s.bar[3].n);
    assert.equal(s.rows.length, 7, "every pair is listed, the canonical ones too (12.12)");
    assert.deepEqual(s.rows.map((r) => r.group), ["au", "gc", "gc", "gu", "nc", "nc", "nc"], "each row knows its part of the bar (13.1)");
    assert.equal(base_pair_section([{ ...pair("B", "B", "wc"), model: 3 }]).model, 3, "the model its pairs come from");
    assert.deepEqual(s.rows.map((r) => r.kind), ["wc", "wc", "wc", "gu", "nc", "nc", "nc"]);
});

// 5D4D (20.9): the free cytidine C2005 is filed under the protein's chain D, so the list said
// "D with G", naming a protein. A side with no sequence position is a free nucleotide.
test("a pair with a free nucleotide names it, not the chain it is filed under", () => {
    let free = { ...pair("G", "D", "wc"), res_1: "DG15", res_2: "C2005", pos_1: 14, pos_2: null };
    let s = base_pair_section([pair("G", "H", "wc"), pair("G", "H", "wc"), free]);
    assert.deepEqual(s.links.map((l) => l.text),
                     ["G with H: 2 pairs", "G with free nucleotide C2005 (filed under chain D): 1 pair"]);
    assert.match(s.free_note, /not part of any chain/);
    assert.equal(base_pair_section([pair("G", "H", "wc")]).free_note, null, "no free nucleotide, no note");
});

// Stage 2 of the 3D: a row the reader picks has to be findable in the
// annotation the viewer computes in the browser, which knows nothing of
// positions along a drawn strand.
test("every row carries its residues as the file names them, for the 3D", () => {
    let row = base_pair_section([pair("A", "B", "wc")]).rows[0];
    assert.deepEqual(row.at, [["A", "G1"], ["B", "C2"]], "chain and residue, for the viewer");
    assert.ok(row.ends.every((e) => typeof e === "string"),
              "and `ends` stay the strand positions the pictures draw with");
});

test("A–U says A–T for DNA and A–U/T when an entry has both", () => {
    let label = (...bases) => base_pair_section(bases.map((b) => pair("A", "A", "wc", "cWW", b))).bar[0].label;
    assert.equal(label("AU"), "cWW A–U");
    assert.equal(label("AT", "CG"), "cWW A–T");
    assert.equal(label("AT", "AU"), "cWW A–U/T");
    assert.equal(label("CG"), "cWW A–U");
});

test("copies that each fold on themselves read as one sentence", () => {
    let same = base_pair_section(["B", "D", "F"].flatMap((c) => [pair(c, c, "wc"), pair(c, c, "nc")]));
    assert.equal(same.sentence, "Chains B, D and F each pair only with themselves, 2 pairs each.");
    let one = base_pair_section([pair("A", "A", "wc")]);
    assert.equal(one.sentence, "Chain A pairs only with itself.");
    let differ = base_pair_section([pair("A", "A", "wc"), pair("B", "B", "wc"), pair("B", "B", "wc")]);
    assert.equal(differ.sentence, "Chains A and B each pair only with themselves (A 1, B 2).");
});

test("a duplex lists its pairing once, whichever strand is written first", () => {
    let s = base_pair_section([pair("A", "B", "wc"), pair("B", "A", "wc"), pair("A", "A", "nc")]);
    assert.equal(s.sentence, null);
    assert.deepEqual(s.links.map((l) => [l.text, l.n]), [["A with B: 2 pairs", 2], ["A with itself: 1 pair", 1]]);
    assert.equal(s.rows[0].chain, "A / B");
    assert.equal(s.rows[2].chain, "A");
});

test("many self-paired chains are counted, not named", () => {
    let chains = Array.from({ length: PAIR_LINKS_SHOWN + 1 }, (_, i) => `C${i}`);
    let s = base_pair_section(chains.map((c) => pair(c, c, "wc")));
    assert.equal(s.sentence, `${chains.length} chains each pair only with themselves, 1 pair each.`);
});

const with_sequence = (work) => with_molecules(async (q) => {
    await q(`INSERT INTO chem_comp (id, mon_nstd_flag, name) VALUES ('PSU', 'n', 'PSEUDOURIDINE')
             ON CONFLICT (id) DO UPDATE SET mon_nstd_flag = 'n', name = EXCLUDED.name`);
    await q(`INSERT INTO entity_poly_seq (entity_id, entry_id, num, mon_id) VALUES
             ('1', 'ZZ02', 1, 'G'), ('1', 'ZZ02', 2, 'C'), ('1', 'ZZ02', 3, 'A'),
             ('1', 'ZZ02', 4, 'G'), ('1', 'ZZ02', 5, 'PSU'),
             ('2', 'ZZ02', 1, 'MET'), ('2', 'ZZ02', 2, 'LYS')`);
    return work(q);
});

const sequence_of = (m, kind) => m.groups.find((g) => g.kind === kind).rows[0].sequence;

test("a sequence marks its modified nucleotides and the positions no chain models", async () => {
    let m = await with_sequence(async (q) =>
        molecule_groups(await entry_contents("ZZ02", q), await entry_residues("ZZ02", q)));
    let rna = sequence_of(m, "RNA");
    assert.deepEqual(rna.lines[0].runs, [
        { text: "GC", mark: null, title: null },
        { text: "AG", mark: "unmodelled", title: "A114–G115: not modelled" },
        { text: "U", mark: "modified", title: "PSU116: PSEUDOURIDINE" }]);
    assert.equal(rna.modified && rna.unmodelled, true);
});

test("a protein's sequence has no modified marks", async () => {
    let m = await with_sequence(async (q) =>
        molecule_groups(await entry_contents("ZZ02", q), await entry_residues("ZZ02", q)));
    assert.deepEqual(sequence_of(m, "Protein").lines[0].runs, [{ text: "MK", mark: null, title: null }]);
});

test("a long sequence breaks into lines of 60 in blocks of 10, letters unchanged", () => {
    let seq = "ACGU".repeat(40);
    let s = sequence_lines(seq);
    assert.deepEqual(s.lines.map((l) => l.start), [1, 61, 121]);
    assert.equal(s.lines[0].runs[0].text, "ACGUACGUAC GUACGUACGU ACGUACGUAC GUACGUACGU ACGUACGUAC GUACGUACGU");
    assert.equal(s.lines.map((l) => l.runs.map((r) => r.text).join("")).join("").replace(/\s/g, ""), seq);
    assert.equal(SEQUENCE_LINE, 60);
});

test("a stretch of unmodelled positions is one span across block spaces", () => {
    let residues = Array.from({ length: 25 }, (_, i) => ({ code: "A", auth: String(i + 1), seen: i < 8 || i > 21 }));
    let runs = sequence_lines("A".repeat(25), residues).lines[0].runs;
    assert.deepEqual(runs.map((r) => [r.text, r.mark, r.title]), [
        ["AAAAAAAA", null, null],
        ["AA AAAAAAAAAA AA", "unmodelled", "A9–A22: not modelled"],
        ["AAA", null, null]]);
});

test("a FASTA file has an RCSB-style header and lines of 80", () => {
    let entity = { id: "2", description: "TRANSFER-RNA, PHE", sequence: "ACGU".repeat(25),
                   chains: [{ label: "B", auth: "B" }, { label: "D", auth: "D" }],
                   source: { segments: [{ organism: "SACCHAROMYCES CEREVISIAE", taxid: 4932 }] } };
    let lines = fasta_of("1ob5", entity).split("\n");
    assert.equal(lines[0], ">1OB5_2|Chains B, D|TRANSFER-RNA, PHE|Saccharomyces cerevisiae (4932)");
    assert.deepEqual(lines.slice(1).map((l) => l.length), [80, 20, 0]);
    assert.equal(fasta_of("1OB5", { ...entity, chains: [{ label: "A" }], source: null }).split("\n")[0],
                 ">1OB5_2|Chain A|TRANSFER-RNA, PHE");
    assert.equal(fasta_of("1OB5", { ...entity, sequence: null }), null);
});

test("an entry FASTA holds every sequenced molecule, or only the nucleic acids", () => {
    let rna = { id: "2", kind: "RNA", description: "TRNA", sequence: "GCGGAUUUAF", chains: [{ label: "B" }] };
    let protein = { id: "1", kind: "Protein", description: "EF-TU", sequence: "AKGEF", chains: [{ label: "A" }] };
    let ligand = { id: "3", kind: "Ligand", description: "MG", sequence: null, chains: [{ label: "G" }] };
    let entities = [rna, protein, ligand];

    assert.equal(entry_fasta("1ob5", entities),
                 ">1OB5_2|Chain B|TRNA\nGCGGAUUUAF\n>1OB5_1|Chain A|EF-TU\nAKGEF\n");
    assert.equal(entry_fasta("1ob5", entities, { na_only: true }), ">1OB5_2|Chain B|TRNA\nGCGGAUUUAF\n");
    assert.deepEqual(fasta_choices(entities), { all: 2, na: 1 });
    assert.equal(entry_fasta("1ob5", [protein], { na_only: true }), null);
    assert.equal(entry_fasta("1ob5", [ligand]), null);
});

async function with_ligands(work) {
    return with_fixture(async (q) => {
        await q(`INSERT INTO chem_comp (id, name, formula) VALUES
                 ('SAM', 'S-ADENOSYLMETHIONINE', 'C15 H22 N6 O5 S'),
                 ('SAH', 'S-ADENOSYL-L-HOMOCYSTEINE', 'C14 H20 N6 O5 S'),
                 ('MG', 'MAGNESIUM ION', 'Mg 2'), ('K', 'POTASSIUM ION', 'K 1'),
                 ('CL', 'CHLORIDE ION', 'Cl -1'), ('GOL', 'GLYCEROL', 'C3 H8 O3'),
                 ('SO4', 'SULFATE ION', 'O4 S -2'), ('HOH', 'WATER', 'H2 O'),
                 ('DOD', 'DEUTERATED WATER', 'D2 O')
                 ON CONFLICT (id) DO NOTHING`);
        let ligands = { ZL01: ["SAM", "MG"], ZL02: ["MG", "K", "CL", "GOL", "SO4"],
                        ZL03: ["HOH"], ZL04: [], ZL06: ["DOD"] };
        for (const [id, codes] of Object.entries(ligands)) {
            await q(`INSERT INTO entry (id) VALUES ($1)`, [id]);
            for (const [i, code] of codes.entries()) {
                await q(`INSERT INTO entity (id, entry_id, type) VALUES ($1, $2, 'non-polymer')`,
                        [String(i + 1), id]);
                await q(`INSERT INTO pdbx_entity_nonpoly (entity_id, entry_id, comp_id) VALUES ($1, $2, $3)`,
                        [String(i + 1), id, code]);
            }
        }
        return work(async (params) => (await matches(params, q)).filter((id) => id.startsWith("ZL")).sort(), q);
    });
}

test("the Ligand box matches a code whole and a name from three letters", async () => {
    let found = await with_ligands(async (m) => ({
        sam: await m({ ligand: "sam" }),
        k: await m({ ligand: "K" }),
        adenosyl: await m({ ligand: "adenosyl" }),
        short: await m({ ligand: "ad" }),
        water: await m({ ligand: "HOH" }),
        excludes: await m({ ligand: "MG", match: "excludes" })
    }));
    assert.deepEqual(found.sam, ["ZL01"]);
    assert.deepEqual(found.k, ["ZL02"]);
    assert.deepEqual(found.adenosyl, ["ZL01"]);
    assert.deepEqual(found.short, []);
    assert.deepEqual(found.water, []);
    assert.deepEqual(found.excludes, ["ZL03", "ZL04", "ZL06"]);
});

test("the structure page splits ions, ligands and water as the filters do (26.7)", async () => {
    let page = await with_ligands(async (m, q) => {
        await q(`INSERT INTO entry (id) VALUES ('ZL07')`);
        await q(`INSERT INTO entity (id, entry_id, type) VALUES ('1', 'ZL07', 'non-polymer')`);
        await q(`INSERT INTO chem_comp (id, name) VALUES ('UNX', 'UNKNOWN ATOM OR ION') ON CONFLICT (id) DO NOTHING`);
        await q(`INSERT INTO pdbx_entity_nonpoly (entity_id, entry_id, comp_id) VALUES ('1', 'ZL07', 'UNX')`);
        let shown = {};
        for (const id of ["ZL01", "ZL02", "ZL03", "ZL04", "ZL06", "ZL07"]) shown[id] = molecule_groups(await entry_contents(id, q));
        let having = (title) => Object.keys(shown).filter((id) => shown[id].groups.some((g) => g.title === title));
        assert.deepEqual(having("Ions"), await m({ has_ion: "With ions" }));
        assert.deepEqual(having("Ligands"), await m({ has_ligand: "With ligands" }));
        return shown;
    });
    let codes = (id) => page[id].groups.map((g) => [g.title, g.rows.map((r) => r.code)]);
    assert.deepEqual(codes("ZL02"), [["Ions", ["MG", "K", "CL", "SO4"]], ["Ligands", ["GOL"]]]);
    assert.equal(page.ZL02.summary, "4 ions · 1 ligand");
    assert.equal(page.ZL01.summary, "1 ion · 1 ligand");
    assert.deepEqual(codes("ZL07"), [["Ions", ["UNX"]]]);
    for (const none of ["ZL03", "ZL04", "ZL06"]) assert.deepEqual(codes(none), []);
});

test("heavy water (DOD, neutron structures) is water, not an ion", async () => {
    let found = await with_ligands(async (m) => ({
        water: await m({ has_water: "With water" }),
        ions: await m({ has_ion: "With ions" }),
        dod: await m({ ligand: "DOD" })
    }));
    assert.deepEqual(found.water, ["ZL03", "ZL06"]);
    assert.ok(!found.ions.includes("ZL06"));
    assert.deepEqual(found.dod, []);
});

test("the Ligands column lists codes in order, water left out", async () => {
    let select = COLUMNS.find((c) => c.key === "ligands").select;
    let shown = await with_fixture(async (q) => {
        await q(`INSERT INTO entry (id) VALUES ('ZL05')`);
        for (const [i, code] of ["SAM", "HOH", "MG"].entries()) {
            await q(`INSERT INTO entity (id, entry_id, type) VALUES ($1, 'ZL05', 'non-polymer')`, [String(i + 1)]);
            await q(`INSERT INTO pdbx_entity_nonpoly (entity_id, entry_id, comp_id) VALUES ($1, 'ZL05', $2)`,
                    [String(i + 1), code]);
        }
        return (await q(`SELECT ${select} AS v FROM entry e WHERE e.id = 'ZL05'`)).rows[0].v;
    });
    assert.equal(shown, "MG, SAM");
});

test("the base-pair export counts every kind and keeps the page's rows", async () => {
    let rows = [
        { chain_1: "A", res_1: "G1", chain_2: "B", res_2: "C24", family: "cWW", kind: "wc", model: 1 },
        { chain_1: "A", res_1: "G2", chain_2: "B", res_2: "U23", family: "cWW", kind: "gu", model: 1 },
        { chain_1: "A", res_1: "A3", chain_2: "B", res_2: "G22", family: "tHS", kind: "nc", model: 1 }];
    let out = base_pair_export("1abc", rows);

    assert.equal(out.entry, "1ABC");
    assert.equal(out.model, 1);
    assert.deepEqual(out.counts, { wc: 1, gu: 1, nc: 1 });
    assert.equal(out.total, out.counts.wc + out.counts.gu + out.counts.nc);
    assert.deepEqual(out.pairs[2], { chain_1: "A", res_1: "A3", chain_2: "B", res_2: "G22", family: "tHS", kind: "nc",
                                     class: null, sub_class: null, napasco: null, rating: null, rmsd: null, nearest: null });

    let lines = base_pairs_csv(rows).trimEnd().split("\n");
    assert.equal(lines[0], "chain_1,res_1,chain_2,res_2,family,kind,class,sub_class,napasco,rating,rmsd,nearest");
    assert.deepEqual(lines.slice(1).map((l) => l.split(",")),
                     out.pairs.map((p) => Object.values(p).map((v) => v ?? "")));

    assert.deepEqual(base_pair_export("1ABC", []), { entry: "1ABC", model: null, total: 0,
                                                    counts: { wc: 0, gu: 0, nc: 0 }, pairs: [] });
    assert.equal(base_pairs_csv([]), "chain_1,res_1,chain_2,res_2,family,kind,class,sub_class,napasco,rating,rmsd,nearest\n");
});

test("NApair's export adds the class and the NAPASCO score of each pair; empty cells stay empty (12.12)", () => {
    let rows = [{ chain_1: "A", res_1: "G1", chain_2: "B", res_2: "C24", family: "cWW", kind: "wc", model: 1,
                  class: "cWW_G-C", sub_class: "cWW_G-C_1", napasco: 2.08, rating: "of_concern", rmsd: 0.795,
                  nearest: "6l9z_J_DG_190_1_555_I_DC_149_1_555" },
                { chain_1: "A", res_1: "A3", chain_2: "B", res_2: "G22", family: "tHS", kind: "nc", model: 1,
                  class: "tHS_A-G", sub_class: null, napasco: null, rating: "not_applicable", rmsd: null, nearest: null }];
    assert.deepEqual(base_pair_export("1abc", rows).pairs[1],
                     { chain_1: "A", res_1: "A3", chain_2: "B", res_2: "G22", family: "tHS", kind: "nc", class: "tHS_A-G",
                       sub_class: null, napasco: null, rating: "not_applicable", rmsd: null, nearest: null });
    assert.equal(base_pairs_csv(rows), "chain_1,res_1,chain_2,res_2,family,kind,class,sub_class,napasco,rating,rmsd,nearest\n"
        + "A,G1,B,C24,cWW,wc,cWW_G-C,cWW_G-C_1,2.08,of_concern,0.795,6l9z_J_DG_190_1_555_I_DC_149_1_555\n"
        + "A,A3,B,G22,tHS,nc,tHS_A-G,,,not_applicable,,\n");
});

test("the nearest curated pair reads as entry, then each base's chain and residue", () => {
    assert.equal(curated_name("6l9z_J_DG_190_1_555_I_DC_149_1_555"), "6L9Z J DG190 – I DC149");
    assert.equal(curated_name("odd_name"), "odd_name", "a name we cannot split is shown as given");
    assert.equal(curated_name(null), null);
});

test("the base-pair rows say which model they come from: the first one present", async () => {
    let pairs = await with_pairs([[3, "A", "G", 1, "B", "C", 8, "cWW"],
                                  [2, "A", "G", 1, "B", "C", 8, "cWW"],
                                  [2, "A", "C", 2, "B", "G", 7, "cWW"]]);
    assert.deepEqual(pairs.map((p) => p.model), [2, 2]);
    assert.equal(base_pair_export("ZZ03", pairs).model, 2);
});

test("the modified group shows its first rows and keeps the rest for a click", async () => {
    let m = molecule_groups({ entities: [], modified: Array.from({ length: 9 }, (_, i) => (
        { code: "PSU", name: "PSEUDOURIDINE", label: "B", auth: "B", positions: [{ num: String(i), seen: true }] })) });
    let group = m.groups.find((g) => g.modified);
    assert.equal(group.shown, MODIFIED_ROWS_SHOWN);
    assert.ok(group.rows.length > group.shown);
});

test("large counts on the page carry thousands separators, like Atoms", () => {
    let rows = detail_rows({ residue_count: 20560, nucleotide_count: 7427, atom_count: 219329 });
    let shown = Object.fromEntries(rows.map((r) => [r.label, r.value]));
    assert.equal(shown.Residues, "20,560");
    assert.equal(shown.Nucleotides, "7,427");
    assert.equal(shown.Atoms, "219,329");
});

test("NtC steps are counted by CANA class, each class named, no class last and apart", () => {
    let t = ntc_section([{ ntc: "AA00", cana: "AAA", n: 31 }, { ntc: "AA08", cana: "AAw", n: 5 },
                         { ntc: "AA01", cana: "AAA", n: 31 }, { ntc: "BB00", cana: "BBB", n: 2 },
                         { ntc: "NANT", cana: "NAN", n: 4 }, { ntc: "XX99", cana: "???", n: 1 },
                         { ntc: "ZZ01", cana: "ZZZ", n: 3 }]);
    assert.deepEqual(t.families.map((f) => [f.name, f.n]),
                     [["A-form family", 67], ["B-form family", 2], ["Other shapes", 3], ["No NtC class", 5]]);
    assert.deepEqual(t.families[0].classes.map((c) => [c.cana, c.name, c.n]),
                     [["AAA", "A-form", 62], ["AAw", "A-like, α/γ switched", 5]], "commonest class first");
    assert.deepEqual(t.families[0].classes[0].ntcs.map((x) => x.ntc), ["AA00", "AA01"], "ties by name");
    assert.deepEqual(t.families[3].classes.map((c) => c.cana), ["NAN"], "no class comes last, apart");
    assert.deepEqual(t.families[3].classes[0].ntcs.map((x) => x.ntc), ["NANT", "XX99"],
                     "a class we do not know is shown as no class, not dropped");
    assert.equal(t.assigned, 72);
    assert.equal(t.unassigned, 5);
    assert.deepEqual(t.key.map((k) => k.code), ["A", "B", "BII", "miB", "Z", "IC", "OPN", "SYN", "N"],
                     "the fold-out shows DNATCO's nine classes");
    assert.ok(t.key.every((k) => k.name && /^#[0-9A-F]{6}$/.test(k.background)));
    let chip = (ntc) => t.families.flatMap((f) => f.classes).flatMap((c) => c.ntcs).find((x) => x.ntc === ntc);
    assert.equal(chip("AA00").background, "#FFEBA1", "each NtC carries its DNATCO colour");
    assert.equal(chip("ZZ01").background, "#01F60E");
    assert.equal(chip("NANT").background, "#F2F2F2");
    assert.deepEqual(ntc_section([]).families, []);
});


test("NAPASCO: the pair total is NApair's own count, the ratings are counted per annotation and kept apart", () => {
    let overall = { score: 2.86, pairs: 168, preferred: 61, of_concern: 99, not_applicable: 10, unpaired: 255 };
    let n = napasco_section(overall, [{ model: 1, ...overall }]);
    assert.deepEqual(n, { ...overall, shown: null, range: null, unpaired_at: [], models: [] }, "one model: no per-model list");
    let lit = napasco_section(overall, [], [{ label: "A", pos: 5, chain: "B", res: "U905" }]);
    assert.deepEqual(lit.unpaired_at, [{ at: "A 5", chain: "B", res: "U905" }], "keyed like the pair ends, so the views can light them (13.1)");
    assert.notEqual(n.preferred + n.of_concern + n.not_applicable, n.pairs, "1ANR: 170 annotations, 168 pairs");

    let models = [{ model: 2, score: 25.1, pairs: 1, preferred: 0, of_concern: 1, not_applicable: 0, unpaired: 2 },
                  { model: 1, score: 80.75, pairs: 2, preferred: 2, of_concern: 0, not_applicable: 0, unpaired: 0 }];
    assert.deepEqual(napasco_section({ ...overall, pairs: 3 }, models).models.map((m) => [m.model, m.score]),
                     [[1, 80.75], [2, 25.1]], "every model, in order");
});

// 20.7: 1ANR said "8 pairs · 255 unpaired": 8 in model 1, 255 in all 20 models together. An NMR
// ensemble is one molecule in 20 shapes, so the line counts the shown model; the range shows how much they differ.
test("NAPASCO: many models give the shown model's counts and the range of pairs across them", () => {
    let overall = { score: 2.86, pairs: 168, preferred: 61, of_concern: 99, not_applicable: 10, unpaired: 255 };
    let m = (model, pairs, unpaired) => ({ model, score: 3, pairs, preferred: 0, of_concern: 0, not_applicable: 0, unpaired });
    let n = napasco_section(overall, [m(2, 9, 11), m(1, 8, 15), m(3, 7, 17)], [], 1);
    assert.deepEqual(n.shown, { model: 1, pairs: 8, unpaired: 15 });
    assert.deepEqual(n.range, { min: 7, max: 9 });
    assert.equal(n.unpaired, 255, "the ensemble's own counts stay, for the NAPASCO score");
    assert.equal(napasco_section(overall, [m(1, 8, 15), m(2, 8, 12)], [], 1).range, null, "all models agree: no range");
    let one = napasco_section(overall, [m(1, 168, 255)], [], 1);
    assert.deepEqual([one.shown, one.range], [null, null], "one model: as before");
});

test("NtC: many models count the model the sequence map draws, and say which", async () => {
    let classes;
    try {
        await transaction(async (q) => {
            await q(`INSERT INTO entry (id) VALUES ('ZZ97')`);
            await q(`INSERT INTO ndb_struct_ntc_step (id, entry_id, pdb_model_number) VALUES
                     (1, 'ZZ97', 1), (2, 'ZZ97', 1), (3, 'ZZ97', 2), (4, 'ZZ97', 2), (5, 'ZZ97', 3), (6, 'ZZ97', 3)`);
            await q(`INSERT INTO ndb_struct_ntc_step_summary (step_id, entry_id, assigned_ntc, assigned_cana) VALUES
                     (1, 'ZZ97', 'AA00', 'AAA'), (2, 'ZZ97', 'NANT', 'NAN'), (3, 'ZZ97', 'AA00', 'AAA'),
                     (4, 'ZZ97', 'AA00', 'AAA'), (5, 'ZZ97', 'AA00', 'AAA'), (6, 'ZZ97', 'AA00', 'AAA')`);
            classes = await entry_ntc_classes("ZZ97", q);
            throw ROLLBACK;
        });
    } catch (err) {
        if (err !== ROLLBACK) throw err;
    }
    let t = ntc_section(classes);
    assert.deepEqual([t.assigned, t.unassigned], [1, 1], "2 steps of model 1, not 6 of all models");
    assert.deepEqual([t.model, t.models], [1, 3]);
    assert.deepEqual([ntc_section([]).model, ntc_section([]).models], [null, 0]);
});

test("NAPASCO: no block without NApair pairs; counts NApair left empty read as 0", () => {
    assert.equal(napasco_section(null, []), null, "no NApair run");
    assert.equal(napasco_section({ score: null, pairs: 0, preferred: null, of_concern: null, not_applicable: null,
                                   unpaired: 0 }, []), null, "470D: NApair found no pairs");
    let all_na = napasco_section({ score: null, pairs: 2, preferred: null, of_concern: null, not_applicable: 2,
                                   unpaired: 0 }, []);
    assert.deepEqual([all_na.score, all_na.preferred, all_na.of_concern, all_na.not_applicable], [null, 0, 0, 2],
                     "pairs, none of them scored");
});

test("every Full search text box shows an example (25.2)", () => {
    let bare = FILTERS.filter((f) => f.kind === "text" && !f.hidden && !f.placeholder).map((f) => f.key);
    assert.deepEqual(bare, ["q"], "only the main search box, which has its own words");
});

test("Author name, Entity name and Assigned NtC offer a dropdown, commonest first (25.2)", async () => {
    for (const [key, list] of [["author_name", "authors"], ["entity_name", "entity_names"], ["assigned_ntc", "ntc_classes"]]) {
        assert.equal(FILTERS.find((f) => f.key === key).suggest, list);
    }
    let [authors, names] = await with_fixture(async (q) => {
        await q(`INSERT INTO entry (id) VALUES ('ZS01'), ('ZS02')`);
        await q(`INSERT INTO citation (id, entry_id, title) VALUES ('primary', 'ZS01', 't'), ('primary', 'ZS02', 't'), ('1', 'ZS02', 't')`);
        await q(`INSERT INTO citation_author (entry_id, citation_id, name, ordinal) VALUES
                 ('ZS01', 'primary', 'Zzyzx, A.', 1), ('ZS02', 'primary', 'Zzyzx, A.', 1), ('ZS02', '1', 'Zzother, B.', 1)`);
        await q(`INSERT INTO entity (entry_id, id, type, pdbx_description) VALUES ('ZS01', '1', 'polymer', 'zzyzx RNA'),
                 ('ZS02', '1', 'polymer', 'zzyzx RNA'), ('ZS02', '2', 'water', 'zzyzx water')`);
        return [await name_suggestions("authors", q), await name_suggestions("entity_names", q)];
    });
    assert.deepEqual(authors.find((a) => a.code === "Zzyzx, A."), { code: "Zzyzx, A.", entries: 2 });
    assert.equal(authors.some((a) => a.code === "Zzother, B."), false, "only the primary citation's authors, as the box searches");
    assert.deepEqual(names.find((n) => n.code === "zzyzx RNA"), { code: "zzyzx RNA", entries: 2 });
    assert.equal(names.some((n) => n.code === "zzyzx water"), false, "water, ions and ligands have their own boxes");
    let ntc = ntc_suggestions();
    assert.equal(ntc.length, 97);
    assert.deepEqual([ntc[0].code, ntc.at(-1).code], ["AA00", "NANT"], "no class last");
    assert.deepEqual(ntc.find((c) => c.code === "BA05"), { code: "BA05", name: "B-form to A-form" });
    assert.deepEqual(ntc.find((c) => c.code === "BB00"), { code: "BB00", name: "B-form" });
});
