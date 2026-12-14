-- NApair data rules (12.5). Each query returns the rows that break it; none
-- may return any. A "note" is a known difference that is counted, not failed.
-- Run: node --env-file=../interface/.env db/check_napair.mjs
-- Tests: db/napair_rules.test.js (all pass on the test DB) and
-- db/test_load_napair.py (each rule catches a planted break).
--
-- The rules the columns can hold alone (cis/trans, edges, family from edges,
-- family number, class in family, sub_class in class, metric only when scored)
-- are CHECK constraints in migrations 020 and 022, and every link is a foreign key.
-- These are the rules that need more than one row.
--
-- Format: "-- rule: <name> | <rule or note> | <what must be true>" then the query.
--
-- A free nucleotide has no residue number (025); its chain alone names it, so
-- rules that compare residues read an empty number as 0, which no chain uses.

-- rule: overall_counts_match_rows | rule | The entry's pair, verdict and unpaired counts equal its rows (verdict counts may be empty only when there are no pairs)
SELECT o.entry_id, o.number_of_basepairs, c.pairs, c.preferred, c.of_concern, c.not_applicable, c.unpaired
FROM ndb_base_pair_overall o
CROSS JOIN LATERAL (SELECT
    (SELECT count(*) FROM ndb_base_pair_list l WHERE l.entry_id = o.entry_id) pairs,
    (SELECT count(*) FROM ndb_base_pair_validation v WHERE v.entry_id = o.entry_id AND v.napasco_annotation = 'preferred') preferred,
    (SELECT count(*) FROM ndb_base_pair_validation v WHERE v.entry_id = o.entry_id AND v.napasco_annotation = 'of_concern') of_concern,
    (SELECT count(*) FROM ndb_base_pair_validation v WHERE v.entry_id = o.entry_id AND v.napasco_annotation = 'not_applicable') not_applicable,
    (SELECT count(*) FROM ndb_base_unpaired_list u WHERE u.entry_id = o.entry_id) unpaired) c
WHERE o.number_of_basepairs IS DISTINCT FROM c.pairs
   OR o.number_of_unpaired IS DISTINCT FROM c.unpaired
   OR (CASE WHEN c.pairs = 0 THEN coalesce(o.number_of_preferred, 0) ELSE o.number_of_preferred END) IS DISTINCT FROM c.preferred
   OR (CASE WHEN c.pairs = 0 THEN coalesce(o.number_of_of_concern, 0) ELSE o.number_of_of_concern END) IS DISTINCT FROM c.of_concern
   OR (CASE WHEN c.pairs = 0 THEN coalesce(o.number_of_not_applicable, 0) ELSE o.number_of_not_applicable END) IS DISTINCT FROM c.not_applicable;

-- rule: model_counts_match_rows | rule | Each model's pair, verdict and unpaired counts equal its rows
SELECT m.entry_id, m.pdb_model_num, m.number_of_basepairs, c.pairs, c.preferred, c.of_concern, c.not_applicable, c.unpaired
FROM ndb_base_pair_overall_model m
CROSS JOIN LATERAL (SELECT
    (SELECT count(*) FROM ndb_base_pair_list l WHERE l.entry_id = m.entry_id AND l.pdb_model_num = m.pdb_model_num) pairs,
    count(*) FILTER (WHERE v.napasco_annotation = 'preferred') preferred,
    count(*) FILTER (WHERE v.napasco_annotation = 'of_concern') of_concern,
    count(*) FILTER (WHERE v.napasco_annotation = 'not_applicable') not_applicable,
    (SELECT count(*) FROM ndb_base_unpaired_list u WHERE u.entry_id = m.entry_id AND u.pdb_model_num = m.pdb_model_num) unpaired
    FROM ndb_base_pair_validation v JOIN ndb_base_pair_list l ON (l.entry_id, l.id) = (v.entry_id, v.base_pair_id)
    WHERE v.entry_id = m.entry_id AND l.pdb_model_num = m.pdb_model_num) c
WHERE m.number_of_basepairs IS DISTINCT FROM c.pairs
   OR m.number_of_unpaired IS DISTINCT FROM c.unpaired
   OR (CASE WHEN c.pairs = 0 THEN coalesce(m.number_of_preferred, 0) ELSE m.number_of_preferred END) IS DISTINCT FROM c.preferred
   OR (CASE WHEN c.pairs = 0 THEN coalesce(m.number_of_of_concern, 0) ELSE m.number_of_of_concern END) IS DISTINCT FROM c.of_concern
   OR (CASE WHEN c.pairs = 0 THEN coalesce(m.number_of_not_applicable, 0) ELSE m.number_of_not_applicable END) IS DISTINCT FROM c.not_applicable;

-- rule: overall_is_sum_of_models | rule | The entry's counts are the sums over its models; an entry with no model has no pairs and no unpaired
SELECT o.entry_id, o.number_of_basepairs, s.pairs, o.number_of_unpaired, s.unpaired
FROM ndb_base_pair_overall o
LEFT JOIN (SELECT entry_id, sum(number_of_basepairs) pairs, sum(coalesce(number_of_preferred, 0)) preferred,
                  sum(coalesce(number_of_of_concern, 0)) of_concern, sum(coalesce(number_of_not_applicable, 0)) not_applicable,
                  sum(number_of_unpaired) unpaired
           FROM ndb_base_pair_overall_model GROUP BY entry_id) s USING (entry_id)
WHERE o.number_of_basepairs IS DISTINCT FROM coalesce(s.pairs, 0)
   OR o.number_of_unpaired IS DISTINCT FROM coalesce(s.unpaired, 0)
   OR coalesce(o.number_of_preferred, 0) IS DISTINCT FROM coalesce(s.preferred, 0)
   OR coalesce(o.number_of_of_concern, 0) IS DISTINCT FROM coalesce(s.of_concern, 0)
   OR coalesce(o.number_of_not_applicable, 0) IS DISTINCT FROM coalesce(s.not_applicable, 0);

-- rule: global_score_only_when_scored | rule | NAPASCO_global (entry and model) is empty exactly when no pair has a score
SELECT entry_id, NULL::int pdb_model_num, napasco_global score, number_of_preferred, number_of_of_concern FROM ndb_base_pair_overall
WHERE (napasco_global IS NULL) <> (coalesce(number_of_preferred, 0) + coalesce(number_of_of_concern, 0) = 0)
UNION ALL
SELECT entry_id, pdb_model_num, napasco_global_model, number_of_preferred, number_of_of_concern FROM ndb_base_pair_overall_model
WHERE (napasco_global_model IS NULL) <> (coalesce(number_of_preferred, 0) + coalesce(number_of_of_concern, 0) = 0);

-- rule: model_is_in_the_structure | rule | Every NApair model exists in the structure's atoms
SELECT m.entry_id, m.pdb_model_num FROM ndb_base_pair_overall_model m
WHERE NOT EXISTS (SELECT 1 FROM atom_site a WHERE a.entry_id = m.entry_id AND a.pdbx_pdb_model_num = m.pdb_model_num);

-- rule: pair_has_annotation | rule | Every pair has at least one annotation
SELECT l.entry_id, l.id FROM ndb_base_pair_list l
WHERE NOT EXISTS (SELECT 1 FROM ndb_base_pair_annotation a WHERE (a.entry_id, a.base_pair_id) = (l.entry_id, l.id));

-- rule: annotation_has_its_validation | rule | Every annotation has its validation, for the same pair
SELECT a.entry_id, a.id, a.base_pair_id, v.base_pair_id validation_pair FROM ndb_base_pair_annotation a
LEFT JOIN ndb_base_pair_validation v ON (v.entry_id, v.id) = (a.entry_id, a.id)
WHERE v.id IS NULL OR v.base_pair_id <> a.base_pair_id;

-- rule: sub_class_once_per_pair | rule | A pair never has the same sub_class twice
SELECT entry_id, base_pair_id, sub_class, count(*) FROM ndb_base_pair_annotation
GROUP BY entry_id, base_pair_id, sub_class HAVING count(*) > 1;

-- rule: scored_pair_has_rmsd_and_nearest | rule | A pair with a verdict other than not_applicable has its RMSD and nearest curated pair
SELECT entry_id, id, napasco_annotation, napair_rmsd, nearest_curated_bp FROM ndb_base_pair_validation
WHERE napasco_annotation <> 'not_applicable' AND (napair_rmsd IS NULL OR nearest_curated_bp IS NULL);

-- rule: nearest_curated_has_same_sub_class | rule | A score is measured against a curated pair of the annotation's own sub_class
SELECT v.entry_id, v.id, a.sub_class, v.nearest_curated_bp FROM ndb_base_pair_validation v
JOIN ndb_base_pair_annotation a ON (a.entry_id, a.id) = (v.entry_id, v.id)
WHERE v.nearest_curated_bp IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM ndb_base_pair_annotation_curated c
                   WHERE c.base_pair_id = v.nearest_curated_bp AND c.sub_class = a.sub_class);

-- rule: curated_pair_has_annotation | rule | Every curated reference pair has its family and class (curated set, no entry)
SELECT c.id FROM ndb_base_pair_list_curated c
WHERE NOT EXISTS (SELECT 1 FROM ndb_base_pair_annotation_curated a WHERE a.base_pair_id = c.id);

-- rule: pair_not_with_itself | rule | A nucleotide never pairs with itself
SELECT entry_id, id FROM ndb_base_pair_list
WHERE (label_asym_id_1, coalesce(label_seq_id_1, 0), label_comp_id_1, struct_oper_id_1) = (label_asym_id_2, coalesce(label_seq_id_2, 0), label_comp_id_2, struct_oper_id_2)
  AND label_alt_id_1 IS NOT DISTINCT FROM label_alt_id_2;

-- rule: pair_listed_once | rule | The same two nucleotides, in the same order, are one pair, not two
SELECT entry_id, pdb_model_num, label_asym_id_1, label_seq_id_1, label_asym_id_2, label_seq_id_2, count(*) FROM ndb_base_pair_list
GROUP BY entry_id, pdb_model_num, label_asym_id_1, label_seq_id_1, label_comp_id_1, label_alt_id_1, struct_oper_id_1,
         label_asym_id_2, label_seq_id_2, label_comp_id_2, label_alt_id_2, struct_oper_id_2
HAVING count(*) > 1;

-- rule: unpaired_listed_once | rule | A nucleotide is listed as unpaired at most once per model
SELECT entry_id, pdb_model_num, label_asym_id, label_seq_id, label_comp_id, count(*) FROM ndb_base_unpaired_list
GROUP BY entry_id, pdb_model_num, label_asym_id, label_seq_id, label_comp_id, label_alt_id, pdb_ins_code
HAVING count(*) > 1;

-- rule: never_paired_and_unpaired | rule | A nucleotide in a pair is not also listed as unpaired in the same model
SELECT u.entry_id, u.pdb_model_num, u.label_asym_id, u.label_seq_id, u.label_comp_id
FROM ndb_base_unpaired_list u
JOIN (SELECT entry_id, pdb_model_num, label_asym_id_1 asym, coalesce(label_seq_id_1, 0) seq, label_comp_id_1 comp, label_alt_id_1 alt FROM ndb_base_pair_list
      UNION
      SELECT entry_id, pdb_model_num, label_asym_id_2, coalesce(label_seq_id_2, 0), label_comp_id_2, label_alt_id_2 FROM ndb_base_pair_list) p
  ON (p.entry_id, p.pdb_model_num, p.asym, p.seq, p.comp) = (u.entry_id, u.pdb_model_num, u.label_asym_id, coalesce(u.label_seq_id, 0), u.label_comp_id)
 AND p.alt IS NOT DISTINCT FROM u.label_alt_id;

-- rule: author_numbers_match_structure | rule | The author chain and number NApair gives each nucleotide are the structure's own
SELECT x.entry_id, x.what, x.asym, x.seq, x.auth_asym, x.auth_seq, p.pdb_strand_id, coalesce(p.pdb_seq_num::text, p.auth_seq_num) structure_seq
FROM (SELECT entry_id, 'pair ' || id || ' first' what, label_asym_id_1 asym, label_entity_id_1 ent, label_seq_id_1 seq, label_comp_id_1 comp, auth_asym_id_1 auth_asym, auth_seq_id_1 auth_seq FROM ndb_base_pair_list
      UNION ALL
      SELECT entry_id, 'pair ' || id || ' second', label_asym_id_2, label_entity_id_2, label_seq_id_2, label_comp_id_2, auth_asym_id_2, auth_seq_id_2 FROM ndb_base_pair_list
      UNION ALL
      SELECT entry_id, 'unpaired ' || id, label_asym_id, label_entity_id, label_seq_id, label_comp_id, auth_asym_id, auth_seq_id FROM ndb_base_unpaired_list) x
JOIN pdbx_poly_seq_scheme p ON (p.entry_id, p.asym_id, p.entity_id, p.seq_id, p.mon_id) = (x.entry_id, x.asym, x.ent, x.seq, x.comp)
WHERE x.auth_asym IS DISTINCT FROM p.pdb_strand_id OR x.auth_seq IS DISTINCT FROM coalesce(p.pdb_seq_num::text, p.auth_seq_num);

-- rule: class_letters_are_parent_bases | note | The class names each nucleotide's parent base (DG -> G, DT and PSU -> U); differs where NApair and the PDB disagree on a modified residue (4OC: PDB parent C, NApair U)
WITH base AS (  -- residue code -> one-letter parent base, for every code in a pair
    SELECT code, CASE b WHEN 'DA' THEN 'A' WHEN 'DG' THEN 'G' WHEN 'DC' THEN 'C'
                        WHEN 'DT' THEN 'U' WHEN 'T' THEN 'U' WHEN 'DU' THEN 'U' ELSE b END letter
    FROM (SELECT c.code, coalesce(cc.parent_comp_id, c.code) b
          FROM (SELECT label_comp_id_1 code FROM ndb_base_pair_list UNION SELECT label_comp_id_2 FROM ndb_base_pair_list) c
          LEFT JOIN chem_comp cc ON cc.id = c.code) s)
SELECT l.entry_id, l.id, l.label_comp_id_1, l.label_comp_id_2, a.class
FROM ndb_base_pair_annotation a
JOIN ndb_base_pair_list l ON (l.entry_id, l.id) = (a.entry_id, a.base_pair_id)
JOIN base b1 ON b1.code = l.label_comp_id_1
JOIN base b2 ON b2.code = l.label_comp_id_2
WHERE b1.letter IN ('A', 'G', 'C', 'U') AND b2.letter IN ('A', 'G', 'C', 'U')
  AND split_part(a.class, '_', 2) <> b1.letter || '-' || b2.letter;

-- rule: free_nucleotide_is_nonpolymer | rule | A nucleotide with no residue number is a free nucleotide: the compound of a non-polymer entity, on that entity's own chain
SELECT x.entry_id, x.what, x.asym, x.ent, x.comp
FROM (SELECT entry_id, 'pair ' || id || ' first' what, label_asym_id_1 asym, label_entity_id_1 ent, label_comp_id_1 comp FROM ndb_base_pair_list WHERE label_seq_id_1 IS NULL
      UNION ALL
      SELECT entry_id, 'pair ' || id || ' second', label_asym_id_2, label_entity_id_2, label_comp_id_2 FROM ndb_base_pair_list WHERE label_seq_id_2 IS NULL
      UNION ALL
      SELECT entry_id, 'unpaired ' || id, label_asym_id, label_entity_id, label_comp_id FROM ndb_base_unpaired_list WHERE label_seq_id IS NULL) x
WHERE NOT EXISTS (SELECT 1 FROM pdbx_entity_nonpoly n JOIN struct_asym s ON (s.entry_id, s.entity_id) = (n.entry_id, n.entity_id)
                  WHERE (n.entry_id, n.entity_id, n.comp_id, s.id) = (x.entry_id, x.ent, x.comp, x.asym));

-- rule: pair_listed_again_reversed | note | The same two nucleotides listed a second time in the other order, as a separate pair with its own annotation (question for Kuba)
SELECT a.entry_id, a.id, b.id reversed_id FROM ndb_base_pair_list a
JOIN ndb_base_pair_list b ON a.entry_id = b.entry_id AND a.pdb_model_num = b.pdb_model_num AND a.id < b.id
 AND (a.label_asym_id_1, coalesce(a.label_seq_id_1, 0), a.label_comp_id_1, a.struct_oper_id_1, a.label_asym_id_2, coalesce(a.label_seq_id_2, 0), a.label_comp_id_2, a.struct_oper_id_2)
   = (b.label_asym_id_2, coalesce(b.label_seq_id_2, 0), b.label_comp_id_2, b.struct_oper_id_2, b.label_asym_id_1, coalesce(b.label_seq_id_1, 0), b.label_comp_id_1, b.struct_oper_id_1)
 AND a.label_alt_id_1 IS NOT DISTINCT FROM b.label_alt_id_2 AND a.label_alt_id_2 IS NOT DISTINCT FROM b.label_alt_id_1;
