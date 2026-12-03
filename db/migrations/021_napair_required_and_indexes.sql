-- NApair (12.4): the items ndb-bp-ext.dic marks mandatory become NOT NULL, the
-- residue and pair links get indexes, and unpaired_list gets the dictionary's
-- details item, which 020 missed (no file uses it yet).
--
-- NOT NULL: all 1,500 files fill these, so this only stops a future file with a
-- gap. A NULL residue number would also skip the residue check entirely
-- (a foreign key with a NULL column is not checked).
--
-- Indexes: deleting an entry deletes its residues, and each deleted residue
-- looks for pairs that still point to it. Without an index matching the link,
-- that look-up scans every pair of the entry, per residue. The annotation index
-- serves the pair -> annotation join the site will use (12.9).

ALTER TABLE ndb_base_pair_annotation
    ALTER COLUMN orientation SET NOT NULL,
    ALTER COLUMN base_1_edge SET NOT NULL,
    ALTER COLUMN base_2_edge SET NOT NULL,
    ALTER COLUMN lw_family_num SET NOT NULL,
    ALTER COLUMN lw_family_name SET NOT NULL,
    ALTER COLUMN class SET NOT NULL,
    ALTER COLUMN sub_class SET NOT NULL;

ALTER TABLE ndb_base_pair_list
    ALTER COLUMN label_seq_id_1 SET NOT NULL,
    ALTER COLUMN label_seq_id_2 SET NOT NULL;

ALTER TABLE ndb_base_unpaired_list
    ALTER COLUMN label_seq_id SET NOT NULL,
    ADD COLUMN details text;

CREATE INDEX idx_bpl_residue_1 ON ndb_base_pair_list
    (entry_id, label_asym_id_1, label_entity_id_1, label_seq_id_1, label_comp_id_1);
CREATE INDEX idx_bpl_residue_2 ON ndb_base_pair_list
    (entry_id, label_asym_id_2, label_entity_id_2, label_seq_id_2, label_comp_id_2);
CREATE INDEX idx_bup_residue ON ndb_base_unpaired_list
    (entry_id, label_asym_id, label_entity_id, label_seq_id, label_comp_id);
CREATE INDEX idx_bpa_pair ON ndb_base_pair_annotation (entry_id, base_pair_id);
