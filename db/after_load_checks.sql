-- NA3DB: checks to run after the rehearsal and after the full load.
-- Read-only: SELECT statements only.
-- From Michaela's handoff (9 Dec 2026). Run on the live database and on a trial load
-- on 9 Dec: every query works on migrations 001 to 024.
--
-- Run: podman exec -i <db container> psql -U na3db -d <database> -X -P pager=off -f - < db/after_load_checks.sql

-- 1. Entries, finished marks and the search document; entries that lack rows in a table the pages need.
--    Query 1 works on today's database. Some counts are expected to be above zero
--    (entries without a citation record, entries without base pairs).
--    no_title, no_citation_title and no_method also count empty values: the loader writes
--    the row even when the file has '?' or '.', so a missing row alone never shows them.
SELECT
  (SELECT count(*) FROM entry) AS entries,
  (SELECT count(*) FROM loaded_entries) AS loaded,
  (SELECT count(*) FROM entry WHERE id NOT IN (SELECT entry_id FROM loaded_entries)) AS partial_entries,
  (SELECT count(*) FROM doc) AS doc_rows,
  (SELECT count(*) FROM entry e WHERE NOT EXISTS (SELECT 1 FROM struct s WHERE s.entry_id = e.id AND btrim(s.title) <> '')) AS no_title,
  (SELECT count(*) FROM entry e WHERE NOT EXISTS (SELECT 1 FROM citation c WHERE c.entry_id = e.id)) AS no_citation,
  (SELECT count(*) FROM entry e WHERE NOT EXISTS (SELECT 1 FROM citation c WHERE c.entry_id = e.id AND btrim(c.title) <> '')) AS no_citation_title,
  (SELECT count(*) FROM entry e WHERE NOT EXISTS (SELECT 1 FROM entity x WHERE x.entry_id = e.id)) AS no_entity,
  (SELECT count(*) FROM entry e WHERE NOT EXISTS (SELECT 1 FROM struct_asym sa WHERE sa.entry_id = e.id)) AS no_asym,
  (SELECT count(*) FROM entry e WHERE NOT EXISTS (SELECT 1 FROM pdbx_poly_seq_scheme p WHERE p.entry_id = e.id)) AS no_seq_scheme,
  (SELECT count(*) FROM entry e WHERE NOT EXISTS (SELECT 1 FROM pdbx_struct_oper_list o WHERE o.entry_id = e.id)) AS no_oper_list,
  (SELECT count(*) FROM entry e WHERE NOT EXISTS (SELECT 1 FROM pdbx_struct_assembly a WHERE a.entry_id = e.id)) AS no_assembly,
  (SELECT count(*) FROM entry e WHERE NOT EXISTS (SELECT 1 FROM exptl x WHERE x.entry_id = e.id AND btrim(x.method) <> '')) AS no_method,
  (SELECT count(*) FROM entry e WHERE NOT EXISTS (SELECT 1 FROM ndb_base_pair_overall n WHERE n.entry_id = e.id)) AS no_napair,
  (SELECT count(*) FROM entry e WHERE NOT EXISTS (SELECT 1 FROM atom_site a WHERE a.entry_id = e.id)) AS no_atoms;

-- 2. Resolution and source organism: gaps here point at a skipped refine, em_3d_reconstruction or source table.
--    no_source is above zero on good data: old synthetic DNA/RNA entries (119D, 1A8N...) have no
--    source table in their files at all (97 of the 1,489 on 9 Dec).
SELECT
  (SELECT count(*) FROM exptl x WHERE x.method ILIKE '%X-RAY%'
     AND NOT EXISTS (SELECT 1 FROM refine r WHERE r.entry_id = x.entry_id AND r.ls_d_res_high IS NOT NULL)) AS xray_no_resolution,
  (SELECT count(*) FROM exptl x WHERE x.method ILIKE '%MICROSCOPY%'
     AND NOT EXISTS (SELECT 1 FROM em_3d_reconstruction m WHERE m.entry_id = x.entry_id AND m.resolution IS NOT NULL)) AS em_no_resolution,
  (SELECT count(*) FROM entry e
    WHERE NOT EXISTS (SELECT 1 FROM entity_src_gen g WHERE g.entry_id = e.id)
      AND NOT EXISTS (SELECT 1 FROM entity_src_nat n WHERE n.entry_id = e.id)
      AND NOT EXISTS (SELECT 1 FROM pdbx_entity_src_syn s WHERE s.entry_id = e.id)) AS no_source;

-- 3. NApair versions in the database: one row means the first 1,489 and the new entries agree.
SELECT software_name, software_version, bp_params_version, count(*)
  FROM ndb_base_pair_provenance GROUP BY 1, 2, 3;

--    State of the link from scores to the curated reference set.
SELECT conname, convalidated FROM pg_constraint WHERE conname = 'fk_bpv_nearest_curated';

-- 4. 2D drawings: how many, for how many entries, and the longest group name (no length limit since migration 024).
SELECT count(*) AS layouts, count(DISTINCT entry_id) AS entries_with_2d, max(length(asym_id)) AS longest_name
  FROM layout_2d;

--    Entries whose derived "modified" flag was never filled in.
SELECT count(*) AS flag_not_set FROM entry WHERE has_nonstandard_residue IS NULL;

-- 5. The heaviest multi-model entries (6WLO is the one that times out today).
SELECT entry_id, count(*) AS models,
       sum(coalesce(number_of_basepairs, 0) + coalesce(number_of_unpaired, 0)) AS pairs_and_unpaired
  FROM ndb_base_pair_overall_model
 GROUP BY entry_id ORDER BY pairs_and_unpaired DESC LIMIT 10;

--    The sequences with the most work for "Same sequence" (entities x length); starts tells apart
--    two sequences of the same length.
SELECT lower(type) AS type, length(s) AS nt, left(s, 12) AS starts, count(*) AS entities, count(DISTINCT entry_id) AS entries
  FROM (SELECT entry_id, type, upper(regexp_replace(pdbx_seq_one_letter_code_can, '\s', '', 'g')) AS s
          FROM entity_poly WHERE type ILIKE '%nucleotide%') x
 WHERE s ~ '^[ACGTU]+$'
 GROUP BY 1, 2, s ORDER BY count(*) * length(s) DESC LIMIT 10;

-- 6. Where the space went: the fifteen largest tables with their indexes.
SELECT relname,
       pg_size_pretty(pg_relation_size(relid))       AS table_size,
       pg_size_pretty(pg_indexes_size(relid))        AS index_size,
       pg_size_pretty(pg_total_relation_size(relid)) AS total_size
  FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 15;
