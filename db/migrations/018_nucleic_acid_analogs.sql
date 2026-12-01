-- Chemically modified nucleic acid analogs: chains whose sugar or backbone is
-- not DNA's or RNA's (PNA, LNA, HNA, ...), asked for in meeting 2.
--
-- Found by residue code, not by entity_poly.type: 1PNN's PNA strand is filed
-- as polydeoxyribonucleotide. Every polymer chain is read, whatever its type,
-- and the entry keeps its DNA or RNA label, so a DNA search still finds an
-- analog bound to DNA. Base-only changes found in nature (PSU, 5MC, OMG) are
-- not analogs; they stay under "Modified nucleotides".
--
-- Each code was checked against the PDB chemical component dictionary
-- (data.rcsb.org/rest/v1/core/chemcomp/<code>) and NAKB's modified nucleotide
-- table (nakb.org/modifiednt.html). Run db/review_analogs.mjs about twice a
-- year to see new sugar and backbone codes that have no family yet.
--
-- analog_families is stored for the same reason as has_nonstandard_residue
-- (migration 006): load_cif.py sets it for every entry it loads, through
-- analog_families_of, and search.test.js checks it still agrees.

CREATE TABLE analog_residue (
    comp_id varchar(10) NOT NULL PRIMARY KEY,
    family  text        NOT NULL
);

COMMENT ON TABLE analog_residue IS
    'Residue codes of nucleic acid analogs and the family each belongs to. '
    'The family values match ANALOGS in filters.js. See db/migrations/018.';

INSERT INTO analog_residue (comp_id, family) VALUES
    -- peptide nucleic acid: an aminoethylglycine backbone
    ('APN', 'PNA'), ('CPN', 'PNA'), ('GPN', 'PNA'), ('TPN', 'PNA'), ('IPN', 'PNA'),
    -- locked nucleic acid: a 2'-O,4'-C methylene bridge
    ('LCA', 'LNA'), ('LCC', 'LNA'), ('LCG', 'LNA'), ('LKC', 'LNA'), ('TLN', 'LNA'),
    -- hexitol nucleic acid: 1',5'-anhydrohexitol sugar
    ('6HC', 'HNA'), ('6HG', 'HNA'), ('6HT', 'HNA'),
    -- glycol nucleic acid: a propylene glycol backbone
    ('ZAD', 'GNA'), ('ZCY', 'GNA'), ('ZGU', 'GNA'), ('ZHP', 'GNA'),
    -- tricyclo-DNA
    ('TCY', 'tcDNA'),
    -- mirror-image RNA (Spiegelmers)
    ('0A', 'L-RNA'), ('0C', 'L-RNA'), ('0G', 'L-RNA'), ('0U', 'L-RNA'),
    -- 2'-fluoro sugar
    ('AF2', '2F'), ('CFZ', '2F'), ('GF2', '2F'), ('UFT', '2F'),
    -- 2'-O-methoxyethyl sugar
    ('A44', 'MOE'), ('C43', 'MOE'), ('G48', 'MOE'), ('U36', 'MOE'),
    -- phosphorothioate backbone
    ('AS', 'PS'), ('C7R', 'PS'), ('OKT', 'PS'), ('PST', 'PS'), ('SSU', 'PS');

CREATE FUNCTION analog_families_of(entry varchar) RETURNS text[]
    LANGUAGE sql STABLE AS $$
    SELECT COALESCE(array_agg(DISTINCT a.family ORDER BY a.family), '{}')
      FROM entity_poly_seq eps
      JOIN analog_residue a ON a.comp_id = eps.mon_id
     WHERE eps.entry_id = entry
$$;

ALTER TABLE entry ADD COLUMN analog_families text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN entry.analog_families IS
    'The analog families (analog_residue.family) in any polymer chain of this '
    'entry. Derived, maintained by db/load_cif.py. See db/migrations/018.';

UPDATE entry SET analog_families = analog_families_of(id);

ANALYZE entry;
