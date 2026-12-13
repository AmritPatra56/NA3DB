-- Page speed on the full archive (18.23). Measured on the 21,553-entry database with
-- EXPLAIN (ANALYZE, BUFFERS), on entries nobody had opened (data not in memory):
--
-- 1. The page header's Atoms (model 1, no water) was counted from atom_site on every
--    visit: 7,431 disk blocks of a 105 GB table, 58 s for one ribosome. It is stored
--    now, as has_nonstandard_residue (006) and analog_families (018) are:
--    load_cif.py sets it for every entry it loads, through atom_count_of, and
--    search.test.js checks it still agrees.
--
-- 2. Indexes that start with the entry. A page reads one entry's rows; an index that
--    starts with another column turns that into one look-up per row, scattered over
--    the whole table.
--    - step summary by (entry, step): its key is (step_id, entry_id), so the 1D/2D
--      steps of a ribosome took 5,519 random reads, up to 28 s (6QZP's sequence map
--      timed out).
--    - residues by (entry, entity): the same-sequence list counts one entity's
--      residues in ~200 entries; by entry alone it read every residue, protein
--      chains too (4V88 timed out).
--    - steps by (entry, chain): the same-sequence list reads one chain's steps.

CREATE FUNCTION atom_count_of(entry varchar) RETURNS int
    LANGUAGE sql STABLE AS $$
    SELECT count(*)::int FROM atom_site
     WHERE entry_id = entry AND pdbx_pdb_model_num = 1 AND label_comp_id NOT IN ('HOH', 'DOD')
$$;

ALTER TABLE entry ADD COLUMN atom_count int NOT NULL DEFAULT 0;

COMMENT ON COLUMN entry.atom_count IS
    'Atoms of model 1, without water. Derived, maintained by db/load_cif.py. See db/migrations/026.';

-- Same rule as atom_count_of, but one straight read of atom_site for all entries.
-- One lookup per entry jumps around the disk: on the full archive that was ~15 h, this is minutes.
UPDATE entry e SET atom_count = c.n
  FROM (SELECT entry_id, count(*)::int AS n FROM atom_site
         WHERE pdbx_pdb_model_num = 1 AND label_comp_id NOT IN ('HOH', 'DOD')
         GROUP BY entry_id) c
 WHERE c.entry_id = e.id;

CREATE INDEX idx_ntc_summary_entry_step ON ndb_struct_ntc_step_summary (entry_id, step_id);
CREATE INDEX idx_pss_entry_entity ON pdbx_poly_seq_scheme (entry_id, entity_id);
CREATE INDEX idx_ntcs_entry_chain ON ndb_struct_ntc_step (entry_id, label_asym_id_1);
