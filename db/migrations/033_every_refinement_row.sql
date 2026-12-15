-- Every _refine and _reflns row of an entry, not only the first.
--
-- Joint X-ray + neutron entries refine each method apart: 7JY2 has a neutron
-- row (1.5 Å) and an X-ray row (1.0 Å), and _refine.pdbx_refine_id names the
-- method of each. Both tables were keyed on entry_id alone, so load_cif.py kept
-- the first row only, and 7JY2 sat in the X-ray 1.5 to 2 Å band.
--
-- ordinal is the row's place in the file (1, 2, ...), as in exptl (019). The
-- card still shows the first row; the method filters read each method's own
-- refine row (filters.js method_resolution). Entries already loaded get their
-- other rows when they are loaded again.

ALTER TABLE refine ADD COLUMN ordinal smallint NOT NULL DEFAULT 1;
ALTER TABLE refine DROP CONSTRAINT refine_pkey;
ALTER TABLE refine ADD PRIMARY KEY (entry_id, ordinal);

ALTER TABLE reflns ADD COLUMN ordinal smallint NOT NULL DEFAULT 1;
ALTER TABLE reflns DROP CONSTRAINT reflns_pkey;
ALTER TABLE reflns ADD PRIMARY KEY (entry_id, ordinal);

COMMENT ON COLUMN refine.ordinal IS
    'The row''s place in the file''s _refine loop, from 1. See db/migrations/033.';
COMMENT ON COLUMN reflns.ordinal IS
    'The row''s place in the file''s _reflns loop, from 1. See db/migrations/033.';
