-- NApair curated reference pairs (12.6): two empty tables, ready for db/load_napair_curated.py, and a stricter
-- key from each NAPASCO score to the annotation and pair it scores.
--
-- NAPASCO scores each pair against curated pairs of the same sub_class. The curated set comes in its own file,
-- ndb-bp-ext-curated.cif (Kuba, Dec 3): categories _ndb_base_pair_list_curated and
-- _ndb_base_pair_annotation_curated, dictionary ndb-bp-ext.dic. 4,710 pairs, 4,718 annotations, 1,020 PDB entries.
-- ndb_base_pair_validation.nearest_curated_bp names one of these pairs by its id.
--
-- No key to entry, entity or residue tables: most curated PDB entries are not in NA3DB, and the label_* fields are
-- per-fragment numbers, not the structure's labels (171 of the 728 pairs from NA3DB entries match). The id spells
-- the pair with author fields: {pdb}_{auth_asym}_{comp}_{auth_seq[.ins]}_{oper} for each base.
--
-- Column names: the mmCIF item in lower case, "l-w" -> "lw".

CREATE TABLE ndb_base_pair_list_curated (
    id                 varchar(80) PRIMARY KEY,
    pdb_accession_code varchar(10) NOT NULL,
    pdb_model_num      integer NOT NULL,
    label_entity_id_1  varchar(20) NOT NULL,
    label_asym_id_1    varchar(20) NOT NULL,
    label_seq_id_1     integer NOT NULL,
    label_comp_id_1    varchar(10) NOT NULL,
    label_alt_id_1     varchar(5),
    pdb_ins_code_1     varchar(5),
    struct_oper_id_1   varchar(20) NOT NULL,
    label_entity_id_2  varchar(20) NOT NULL,
    label_asym_id_2    varchar(20) NOT NULL,
    label_seq_id_2     integer NOT NULL,
    label_comp_id_2    varchar(10) NOT NULL,
    label_alt_id_2     varchar(5),
    pdb_ins_code_2     varchar(5),
    struct_oper_id_2   varchar(20) NOT NULL,
    auth_asym_id_1     varchar(10) NOT NULL,
    auth_seq_id_1      varchar(20) NOT NULL,
    auth_asym_id_2     varchar(10) NOT NULL,
    auth_seq_id_2      varchar(20) NOT NULL
);
COMMENT ON TABLE ndb_base_pair_list_curated IS 'NApair: curated reference pairs that NAPASCO compares against. Not tied to NA3DB entries.';
COMMENT ON COLUMN ndb_base_pair_list_curated.pdb_accession_code IS 'As in the file (lower case); may be an entry NA3DB does not have.';
COMMENT ON COLUMN ndb_base_pair_list_curated.label_seq_id_1 IS 'Fragment numbering from the curated file, not the structure''s label_seq_id. Use the auth_* fields.';

CREATE TABLE ndb_base_pair_annotation_curated (
    id             integer PRIMARY KEY,
    base_pair_id   varchar(80) NOT NULL REFERENCES ndb_base_pair_list_curated(id) ON DELETE CASCADE,
    orientation    varchar(10) NOT NULL,
    base_1_edge    varchar(20) NOT NULL,
    base_2_edge    varchar(20) NOT NULL,
    lw_family_num  smallint NOT NULL,
    lw_family_name varchar(10) NOT NULL,
    class          varchar(30) NOT NULL,
    sub_class      varchar(50) NOT NULL,
    -- The same family rules as ndb_base_pair_annotation (migration 020).
    CONSTRAINT bpac_orientation CHECK (orientation IN ('cis', 'trans')),
    CONSTRAINT bpac_edges CHECK (base_1_edge IN ('Watson-Crick', 'Hoogsteen', 'Sugar') AND base_2_edge IN ('Watson-Crick', 'Hoogsteen', 'Sugar')),
    CONSTRAINT bpac_family_from_edges CHECK (lw_family_name = left(orientation, 1) || left(base_1_edge, 1) || left(base_2_edge, 1)),
    CONSTRAINT bpac_family_num CHECK (lw_family_num = array_position(ARRAY['cWW', 'tWW', 'cWH', 'tWH', 'cWS', 'tWS',
                                                  'cHH', 'tHH', 'cHS', 'tHS', 'cSS', 'tSS']::varchar[], lw_family_name)),
    CONSTRAINT bpac_class_in_family CHECK (starts_with(class, lw_family_name || '_')),
    CONSTRAINT bpac_sub_class_in_class CHECK (starts_with(sub_class, class || '_'))
);
COMMENT ON TABLE ndb_base_pair_annotation_curated IS 'NApair: Leontis-Westhof family and class of each curated pair. 8 pairs have two.';
CREATE INDEX idx_bpac_pair ON ndb_base_pair_annotation_curated (base_pair_id);

-- nearest_curated_bp becomes a real link. NOT VALID: the 420,046 scores already loaded point at curated pairs that
-- are not loaded yet; the curated loader runs VALIDATE CONSTRAINT once they are. New rows are checked from now on.
-- DEFERRABLE so a reload of the curated set (delete all, load all) is checked at commit, not row by row.
-- No ON DELETE: a curated pair still named by a score cannot be removed.
ALTER TABLE ndb_base_pair_validation
    ADD CONSTRAINT fk_bpv_nearest_curated FOREIGN KEY (nearest_curated_bp)
        REFERENCES ndb_base_pair_list_curated(id) DEFERRABLE INITIALLY DEFERRED NOT VALID;
-- The key check on a curated delete looks scores up by this column.
SET LOCAL statement_timeout = '10min';
CREATE INDEX idx_bpv_nearest_curated ON ndb_base_pair_validation (nearest_curated_bp);

-- A score belongs to one annotation (same id, our reading: the dictionary only links validation.base_pair_id to the
-- pair) and to that annotation's pair. One key on (entry_id, id, base_pair_id) checks both, so a score can never
-- name a different pair than the annotation it scores. Replaces the key on (entry_id, id) from migration 020.
-- All 423,432 loaded scores already fit it.
ALTER TABLE ndb_base_pair_annotation
    ADD CONSTRAINT bpa_id_pair_key UNIQUE (entry_id, id, base_pair_id);
ALTER TABLE ndb_base_pair_validation DROP CONSTRAINT ndb_base_pair_validation_entry_id_id_fkey;
ALTER TABLE ndb_base_pair_validation
    ADD CONSTRAINT fk_bpv_annotation FOREIGN KEY (entry_id, id, base_pair_id)
        REFERENCES ndb_base_pair_annotation(entry_id, id, base_pair_id) ON DELETE CASCADE;
