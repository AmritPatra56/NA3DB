-- 027: each chain's confal, stored at load (18.23).
--
-- Same sequence marks the best model of a group: best resolution, then the most confident
-- backbone (the chain's mean confal), then the most nucleotides modelled. On the full archive
-- a ribosome chain has ~200 others with its sequence, and reading all their backbone steps
-- on each visit ran past the 15 s limit. The mean is kept here, so the page reads one row
-- per chain and compares in full only the rows it shows.
--
-- chain_confal_calc says how the mean is taken, as the comparison takes it (search.js
-- mean_confal): steps of the entry's first model, inside one chain, to the next nucleotide,
-- the first alternate of each, with an NtC class other than NANT and a confal.
-- db/load_cif.py refills an entry's rows from it; search.test.js checks they still agree.

CREATE VIEW chain_confal_calc AS
-- The first model as a window over the entry's steps: a lookup per step on the full archive
-- (one ribosome, 10,377 steps) took 25 s; this reads them once.
WITH t AS (SELECT t.*, min(coalesce(t.pdb_model_number, 1)) OVER (PARTITION BY t.entry_id) AS first_model
             FROM ndb_struct_ntc_step t),
     d AS (SELECT DISTINCT ON (t.entry_id, t.label_asym_id_1, t.label_seq_id_1)
                  t.entry_id, t.label_asym_id_1 AS asym_id, s.assigned_ntc AS ntc, s.confal_score AS confal
             FROM t
             JOIN ndb_struct_ntc_step_summary s ON s.entry_id = t.entry_id AND s.step_id = t.id
            WHERE coalesce(t.pdb_model_number, 1) = t.first_model
              AND t.label_asym_id_2 = t.label_asym_id_1 AND t.label_seq_id_2 = t.label_seq_id_1 + 1
            ORDER BY t.entry_id, t.label_asym_id_1, t.label_seq_id_1,
                     coalesce(t.label_alt_id_1, ''), coalesce(t.label_alt_id_2, ''), t.id)
SELECT entry_id, asym_id,
       round(avg(confal::numeric) FILTER (WHERE ntc <> '' AND ntc <> 'NANT' AND confal IS NOT NULL))::int AS confal
  FROM d
 GROUP BY entry_id, asym_id;

CREATE TABLE chain_confal (
    entry_id varchar NOT NULL REFERENCES entry (id) ON DELETE CASCADE,
    asym_id  varchar NOT NULL,
    confal   int,
    PRIMARY KEY (entry_id, asym_id)
);

COMMENT ON TABLE chain_confal IS
    'Mean confal of each chain. Derived, maintained by db/load_cif.py. See db/migrations/027.';

-- One pass over the steps for every entry: one entry at a time is ~21,000 index lookups.
SET LOCAL work_mem = '1GB';
INSERT INTO chain_confal SELECT * FROM chain_confal_calc;
