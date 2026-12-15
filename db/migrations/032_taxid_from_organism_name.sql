-- Taxonomy numbers for sources that give an organism name but no number.
--
-- 57 sources in 44 older entries name the organism (1ASY: Saccharomyces
-- cerevisiae) and leave pdbx_ncbi_taxonomy_id empty. Browse by kingdom works
-- from the number, so those entries were missing from Eukaryotes, Bacteria,
-- Archaea and Viruses (found comparing with RCSB, 24.2). Each name below has
-- exactly one NCBI Taxonomy match, and the same number is in taxonomy.json.
-- Left empty: "Enterobacter sp." and "Synthetic" (no single taxon) and fields
-- naming two organisms ("Homo sapiens, Rattus rattus"). load_cif.py reads this
-- list too (KNOWN_TAXIDS).

CREATE TEMP TABLE known_taxid (name text PRIMARY KEY, taxid integer NOT NULL);
INSERT INTO known_taxid VALUES
    ('arabidopsis thaliana', 3702),
    ('bacillus stearothermophilus', 1422),
    ('bacteriophage n4', 2886925),
    ('bacteriophage p1', 2886926),
    ('bacteriophage rb69', 12353),
    ('escherichia coli', 562),
    ('homo sapiens', 9606),
    ('saccharomyces cerevisiae', 4932),
    ('spodoptera frugiperda', 7108),
    ('streptomyces', 1883),
    ('sulfolobus solfataricus', 2287),
    ('synthetic construct', 32630);

UPDATE entity_src_gen g SET pdbx_gene_src_ncbi_taxonomy_id = k.taxid
  FROM known_taxid k
 WHERE g.pdbx_gene_src_ncbi_taxonomy_id IS NULL AND lower(trim(g.pdbx_gene_src_scientific_name)) = k.name;

UPDATE entity_src_nat n SET pdbx_ncbi_taxonomy_id = k.taxid
  FROM known_taxid k
 WHERE n.pdbx_ncbi_taxonomy_id IS NULL AND lower(trim(n.pdbx_organism_scientific)) = k.name;

UPDATE pdbx_entity_src_syn y SET ncbi_taxonomy_id = k.taxid
  FROM known_taxid k
 WHERE y.ncbi_taxonomy_id IS NULL AND lower(trim(y.organism_scientific)) = k.name;

DROP TABLE known_taxid;
