-- NApair (18.22): a free nucleotide (a non-polymer GMP or CMP, not in a chain)
-- has no residue number, and NApair writes it as '?' (11BQ, 5D4D, 9MTD and 17
-- more). 021 made the number required, so those entries were refused.
--
-- The number may now be empty. A foreign key with an empty column is not
-- checked, so napair_rules.sql (free_nucleotide_is_nonpolymer) and the loader
-- check instead that an empty number is only on a non-polymer entity's own
-- compound and chain. No data changes.

ALTER TABLE ndb_base_pair_list
    ALTER COLUMN label_seq_id_1 DROP NOT NULL,
    ALTER COLUMN label_seq_id_2 DROP NOT NULL;

ALTER TABLE ndb_base_unpaired_list
    ALTER COLUMN label_seq_id DROP NOT NULL;
