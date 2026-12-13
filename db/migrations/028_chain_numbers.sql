-- 028: each chain's length and nucleotides modelled, stored with its confal (18.23).
--
-- Same sequence lists every entry with a chain's sequence: for a ribosome chain 200 to 500
-- entries. Counting each chain's residues from pdbx_poly_seq_scheme on each visit took 3 to
-- 4.5 s; these rows make the table and its best model one small read. chain_confal (027)
-- becomes a column here.
--
-- chain_numbers_calc says how each number is taken, as the page took it from the residues
-- (search.js same_sequence_members) and the steps (chain_confal_calc, 027).
-- db/load_cif.py refills an entry's rows from it; search.test.js checks they still agree.

CREATE VIEW chain_numbers_calc AS
WITH s AS (SELECT entry_id, entity_id, asym_id, min(pdb_strand_id) AS auth,
                  count(DISTINCT seq_id) FILTER (WHERE auth_mon_id IS NOT NULL AND auth_mon_id NOT IN ('?', ''))::int AS seen,
                  count(DISTINCT seq_id)::int AS length
             FROM pdbx_poly_seq_scheme
            GROUP BY entry_id, entity_id, asym_id)
SELECT s.entry_id, s.asym_id, s.entity_id, s.auth, s.seen, s.length, c.confal
  FROM s
  LEFT JOIN chain_confal_calc c ON c.entry_id = s.entry_id AND c.asym_id = s.asym_id;

CREATE TABLE chain_numbers (
    entry_id  varchar NOT NULL REFERENCES entry (id) ON DELETE CASCADE,
    asym_id   varchar NOT NULL,
    entity_id varchar NOT NULL,
    auth      varchar,
    seen      int NOT NULL,
    length    int NOT NULL,
    confal    int,
    PRIMARY KEY (entry_id, asym_id)
);

COMMENT ON TABLE chain_numbers IS
    'Length, nucleotides modelled and mean confal of each chain. Derived, maintained by db/load_cif.py. See db/migrations/028.';

-- One pass over the residues and steps for every entry.
SET LOCAL work_mem = '1GB';
INSERT INTO chain_numbers SELECT * FROM chain_numbers_calc;

DROP TABLE chain_confal;
