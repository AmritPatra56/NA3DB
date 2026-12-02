-- NApair base pairs (12.3): seven empty tables, ready for the loader (12.4).
--
-- NApair (Kuba) gives every pair its two nucleotides, the symmetry operator of
-- each, a Leontis-Westhof annotation and a NAPASCO score, plus the nucleotides
-- in no pair. Source: the _ndb_base_pair_* and _ndb_base_unpaired_list
-- categories in /napair/data/*_napair.cif, dictionary ndb-bp-ext.dic.
--
-- The NApair tables take the mmCIF category names, so the old FR3D tables move
-- to fr3d_*. They stay for the FR3D vs NApair comparison (12.8) and are dropped
-- in 12.19. Until 12.9 the site keeps reading FR3D, now under fr3d_*.
--
-- Column names: the NApair mmCIF item in lower case, "l-w" -> "lw".
-- Checked on 1D8X, 1JUX, 1FKY, 5J8B, 1YUJ and 3JCE: every row loads, and rows
-- with a wrong nucleotide, entity, chain, operator or model are refused. All
-- 423,594 annotations in the files pass the family checks below.

-- FR3D pairs move aside; NApair takes the ndb_base_pair_* names. Dropped in 12.19.
ALTER TABLE ndb_base_pair_list RENAME TO fr3d_base_pair_list;
ALTER TABLE ndb_base_pair_annotation RENAME TO fr3d_base_pair_annotation;
-- A table rename keeps its keys, indexes and sequence names. Rename them too, so the NApair tables below get
-- the plain names (ndb_base_pair_list_pkey, not ..._pkey1) and no name points at the wrong table.
ALTER TABLE fr3d_base_pair_list RENAME CONSTRAINT ndb_base_pair_list_pkey TO fr3d_base_pair_list_pkey;
ALTER TABLE fr3d_base_pair_list RENAME CONSTRAINT fk_bpl_entry TO fk_fr3d_bpl_entry;
ALTER INDEX idx_bpl_entry RENAME TO idx_fr3d_bpl_entry;
ALTER TABLE fr3d_base_pair_annotation RENAME CONSTRAINT ndb_base_pair_annotation_pkey TO fr3d_base_pair_annotation_pkey;
ALTER TABLE fr3d_base_pair_annotation RENAME CONSTRAINT fk_bpa_entry TO fk_fr3d_bpa_entry;
ALTER TABLE fr3d_base_pair_annotation RENAME CONSTRAINT fk_bpa_pair TO fk_fr3d_bpa_pair;
ALTER INDEX idx_bpa_entry RENAME TO idx_fr3d_bpa_entry;
ALTER INDEX idx_bpa_pair RENAME TO idx_fr3d_bpa_pair;
ALTER SEQUENCE ndb_base_pair_annotation_id_seq RENAME TO fr3d_base_pair_annotation_id_seq;
COMMENT ON TABLE fr3d_base_pair_list IS 'Old FR3D base pairs, kept for the FR3D vs NApair comparison (12.8). Dropped in 12.19.';
COMMENT ON TABLE fr3d_base_pair_annotation IS 'Old FR3D Leontis-Westhof annotation. Dropped in 12.19.';

-- One residue = (entry, chain, entity, seq, monomer). (entry, chain, seq, monomer) alone has no duplicates in the
-- 1,489 entries and a chain has one entity, so this is still one row per residue. Entity is in the key so a NApair
-- row that names the wrong entity for its chain finds no residue and is refused.
-- Building this key reads all 4.7M residues, longer than the 15 s cap in db.js. SET LOCAL lifts it for this
-- migration's transaction only.
SET LOCAL statement_timeout = '10min';
ALTER TABLE pdbx_poly_seq_scheme
    ADD CONSTRAINT pdbx_poly_seq_scheme_residue_key UNIQUE (entry_id, asym_id, entity_id, seq_id, mon_id);

CREATE TABLE ndb_base_pair_provenance (
    entry_id          varchar(20) NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
    software_id       varchar(20) NOT NULL,
    software_name     varchar(50),
    software_version  varchar(20),
    software_url      text,
    bp_params_version varchar(20),
    details           text,
    PRIMARY KEY (entry_id, software_id)
);
COMMENT ON TABLE ndb_base_pair_provenance IS 'NApair: which software and parameter version made the pairs.';

CREATE TABLE ndb_base_pair_overall (
    entry_id                 varchar(20) PRIMARY KEY REFERENCES entry(id) ON DELETE CASCADE,
    napasco_global           real CHECK (napasco_global BETWEEN 0 AND 100),
    number_of_basepairs      integer,
    number_of_preferred      integer,
    number_of_of_concern     integer,
    number_of_not_applicable integer,
    number_of_unpaired       integer
);
COMMENT ON TABLE ndb_base_pair_overall IS 'NApair: one row per entry, NAPASCO global score and counts.';
COMMENT ON COLUMN ndb_base_pair_overall.number_of_basepairs IS 'Counts pairs; preferred + of_concern + not_applicable counts annotations (Kuba Q3).';

CREATE TABLE ndb_base_pair_overall_model (
    entry_id                 varchar(20) NOT NULL REFERENCES ndb_base_pair_overall(entry_id) ON DELETE CASCADE,
    pdb_model_num            integer NOT NULL,
    napasco_global_model     real CHECK (napasco_global_model BETWEEN 0 AND 100),
    number_of_basepairs      integer,
    number_of_preferred      integer,
    number_of_of_concern     integer,
    number_of_not_applicable integer,
    number_of_unpaired       integer,
    PRIMARY KEY (entry_id, pdb_model_num)
);
COMMENT ON TABLE ndb_base_pair_overall_model IS 'NApair: the same score and counts per model.';

CREATE TABLE ndb_base_pair_list (
    entry_id          varchar(20) NOT NULL,
    id                integer NOT NULL,
    pdb_model_num     integer NOT NULL,
    label_asym_id_1   varchar(20) NOT NULL,
    label_entity_id_1 varchar(20) NOT NULL,
    label_seq_id_1    integer,
    label_comp_id_1   varchar(10) NOT NULL,
    pdb_ins_code_1    varchar(5),
    label_alt_id_1    varchar(5),
    struct_oper_id_1  varchar(20) NOT NULL,
    label_asym_id_2   varchar(20) NOT NULL,
    label_entity_id_2 varchar(20) NOT NULL,
    label_seq_id_2    integer,
    label_comp_id_2   varchar(10) NOT NULL,
    pdb_ins_code_2    varchar(5),
    label_alt_id_2    varchar(5),
    struct_oper_id_2  varchar(20) NOT NULL,
    auth_asym_id_1    varchar(10),
    auth_seq_id_1     varchar(20),
    auth_asym_id_2    varchar(10),
    auth_seq_id_2     varchar(20),
    PRIMARY KEY (entry_id, id),
    FOREIGN KEY (entry_id, pdb_model_num) REFERENCES ndb_base_pair_overall_model(entry_id, pdb_model_num) ON DELETE CASCADE,
    FOREIGN KEY (label_entity_id_1, entry_id) REFERENCES entity(id, entry_id) ON DELETE CASCADE,
    FOREIGN KEY (label_entity_id_2, entry_id) REFERENCES entity(id, entry_id) ON DELETE CASCADE,
    FOREIGN KEY (entry_id, label_asym_id_1, label_entity_id_1, label_seq_id_1, label_comp_id_1)
        REFERENCES pdbx_poly_seq_scheme(entry_id, asym_id, entity_id, seq_id, mon_id) ON DELETE CASCADE,
    FOREIGN KEY (entry_id, label_asym_id_2, label_entity_id_2, label_seq_id_2, label_comp_id_2)
        REFERENCES pdbx_poly_seq_scheme(entry_id, asym_id, entity_id, seq_id, mon_id) ON DELETE CASCADE,
    FOREIGN KEY (entry_id, struct_oper_id_1) REFERENCES pdbx_struct_oper_list(entry_id, id) ON DELETE CASCADE,
    FOREIGN KEY (entry_id, struct_oper_id_2) REFERENCES pdbx_struct_oper_list(entry_id, id) ON DELETE CASCADE
);
COMMENT ON TABLE ndb_base_pair_list IS 'NApair: one row per base pair, the two residues and their symmetry operators.';

CREATE TABLE ndb_base_pair_annotation (
    entry_id       varchar(20) NOT NULL,
    id             integer NOT NULL,
    base_pair_id   integer NOT NULL,
    orientation    varchar(10),
    base_1_edge    varchar(20),
    base_2_edge    varchar(20),
    lw_family_num  smallint,
    lw_family_name varchar(10),
    class          varchar(30),
    sub_class      varchar(50),
    details        text,
    PRIMARY KEY (entry_id, id),
    FOREIGN KEY (entry_id, base_pair_id) REFERENCES ndb_base_pair_list(entry_id, id) ON DELETE CASCADE,
    CONSTRAINT bpa_orientation CHECK (orientation IN ('cis', 'trans')),
    CONSTRAINT bpa_edges CHECK (base_1_edge IN ('Watson-Crick', 'Hoogsteen', 'Sugar') AND base_2_edge IN ('Watson-Crick', 'Hoogsteen', 'Sugar')),
    -- The family is spelled from the other three: cis + Watson-Crick + Watson-Crick = cWW.
    CONSTRAINT bpa_family_from_edges CHECK (lw_family_name = left(orientation, 1) || left(base_1_edge, 1) || left(base_2_edge, 1)),
    -- The 12 Leontis-Westhof families in their standard order, 1 = cWW ... 12 = tSS.
    CONSTRAINT bpa_family_num CHECK (lw_family_num = array_position(ARRAY['cWW', 'tWW', 'cWH', 'tWH', 'cWS', 'tWS',
                                                 'cHH', 'tHH', 'cHS', 'tHS', 'cSS', 'tSS']::varchar[], lw_family_name)),
    -- Each name extends the one before it: cWW, cWW_G-C, cWW_G-C_1.
    CONSTRAINT bpa_class_in_family CHECK (starts_with(class, lw_family_name || '_')),
    CONSTRAINT bpa_sub_class_in_class CHECK (starts_with(sub_class, class || '_'))
);
COMMENT ON TABLE ndb_base_pair_annotation IS 'NApair: Leontis-Westhof family and class. 3,952 pairs have two annotations (Kuba Q2).';

CREATE TABLE ndb_base_pair_validation (
    entry_id           varchar(20) NOT NULL,
    id                 integer NOT NULL,
    base_pair_id       integer NOT NULL,
    napair_rmsd        real,
    napasco_metric     real CHECK (napasco_metric BETWEEN 0 AND 100),
    napasco_annotation varchar(20) NOT NULL CHECK (napasco_annotation IN ('preferred', 'of_concern', 'not_applicable')),
    nearest_curated_bp text,
    details            text,
    PRIMARY KEY (entry_id, id),
    FOREIGN KEY (entry_id, id) REFERENCES ndb_base_pair_annotation(entry_id, id) ON DELETE CASCADE,
    CONSTRAINT bpv_no_metric_when_not_applicable CHECK ((napasco_annotation = 'not_applicable') = (napasco_metric IS NULL))
);
COMMENT ON TABLE ndb_base_pair_validation IS 'NApair: NAPASCO score for each annotation (1:1, same id).';

CREATE TABLE ndb_base_unpaired_list (
    entry_id        varchar(20) NOT NULL,
    id              integer NOT NULL,
    pdb_model_num   integer NOT NULL,
    label_entity_id varchar(20) NOT NULL,
    label_asym_id   varchar(20) NOT NULL,
    label_seq_id    integer,
    label_comp_id   varchar(10) NOT NULL,
    label_alt_id    varchar(5),
    pdb_ins_code    varchar(5),
    auth_asym_id    varchar(10),
    auth_seq_id     varchar(20),
    PRIMARY KEY (entry_id, id),
    FOREIGN KEY (entry_id, pdb_model_num) REFERENCES ndb_base_pair_overall_model(entry_id, pdb_model_num) ON DELETE CASCADE,
    FOREIGN KEY (label_entity_id, entry_id) REFERENCES entity(id, entry_id) ON DELETE CASCADE,
    FOREIGN KEY (entry_id, label_asym_id, label_entity_id, label_seq_id, label_comp_id)
        REFERENCES pdbx_poly_seq_scheme(entry_id, asym_id, entity_id, seq_id, mon_id) ON DELETE CASCADE
);
COMMENT ON TABLE ndb_base_unpaired_list IS 'NApair: nucleotides in no base pair.';
