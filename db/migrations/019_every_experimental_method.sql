-- Every experimental method of an entry, not only the first.
--
-- _exptl is a loop: one row per method used to make the one deposited model.
-- 1OLN (NMR distances, then docking) lists SOLUTION NMR and THEORETICAL MODEL;
-- the full archive adds joint X-ray + neutron entries and the like. The table
-- was keyed on entry_id alone, so load_cif.py kept the first row only.
--
-- ordinal is the row's place in the file (1, 2, ...), so the methods read in
-- the depositor's order. Search shows them joined on one card (search.js
-- ENTRY_JOINS); the Method filter asks whether an entry has a method, so an
-- entry is found under each of its methods.

ALTER TABLE exptl ADD COLUMN ordinal smallint NOT NULL DEFAULT 1;
ALTER TABLE exptl DROP CONSTRAINT exptl_pkey;
ALTER TABLE exptl ADD PRIMARY KEY (entry_id, ordinal);

COMMENT ON TABLE exptl IS
    'Experimental methods, one row per _exptl row in the file. Parent: entry.';
COMMENT ON COLUMN exptl.ordinal IS
    'The row''s place in the file''s _exptl loop, from 1. See db/migrations/019.';

-- The one entry of the first 1,489 that lost a method. Databases without 1OLN
-- (the test seed) are left as they are; later loads keep every row themselves.
INSERT INTO exptl (entry_id, method, ordinal)
SELECT '1OLN', 'THEORETICAL MODEL', 2
 WHERE EXISTS (SELECT 1 FROM entry WHERE id = '1OLN')
ON CONFLICT DO NOTHING;
