-- 030: the analog families rebuilt for the full archive from NAKB.
--
-- Migration 018 named 36 codes from the 1,489 entries. On the 21,553 the review found
-- many more. Each non-standard nucleotide code in the loaded chains was read against
-- NAKB's change records (rna.bgsu.edu/modified/modified_to_change_data.json, the data of
-- nakb.org/modifiednt.html), which say what changed against the parent nucleotide:
--   a full mirror image (chirality_reversal)            L-RNA, also L-DNA
--   sulfur for OP1, OP2 or OP3                          PS
--   fluorine at 2'                                      2F, also on arabinose (FANA)
--   a new bond between 2' and 4'                        LNA
--   a new bond between 3' and 5'                        tcDNA
--   C2' flipped, 2'-OH on the other face                araNA
-- and by name for whole-backbone changes (PNA, HNA, ANA, GNA, TNA, MOE).
-- Not analogs: 2',3'-cyclic phosphates (CCC, A23), base-to-sugar links (02I), base-only
-- changes (PSU, 5MC) and 2'-O-methyl alone (OMG): those stay "Modified nucleotides".
-- Left out until decided: 5'-S phosphorothiolates (TGP, SPT, TPC), a cyclohexene sugar
-- (XTF), methanocarba (0KZ), 2'-O,3'-C bridged arabinose (TLB, TLC) and beta-L sugars
-- that are not a whole mirror image (XEC, XE6, A1CAL, A1CAM).
--
-- A code may now be in two families: F2T is 2'-fluoro and phosphorothioate.

ALTER TABLE analog_residue DROP CONSTRAINT analog_residue_pkey;
ALTER TABLE analog_residue ADD PRIMARY KEY (comp_id, family);

DELETE FROM analog_residue;

INSERT INTO analog_residue (comp_id, family) VALUES
    -- peptide nucleic acid: an aminoethylglycine backbone
    ('APN', 'PNA'), ('CPN', 'PNA'), ('GPN', 'PNA'), ('IPN', 'PNA'), ('TPN', 'PNA'),
    -- locked nucleic acid and its relatives: a 2'-4' bridge (LNA, alpha-L-LNA, cEt)
    ('05A', 'LNA'), ('05H', 'LNA'), ('10C', 'LNA'), ('1TL', 'LNA'), ('9V9', 'LNA'), ('ATL', 'LNA'),
    ('CSM', 'LNA'), ('LCA', 'LNA'), ('LCC', 'LNA'), ('LCG', 'LNA'), ('LKC', 'LNA'), ('LR6', 'LNA'),
    ('OIQ', 'LNA'), ('RCE', 'LNA'), ('TLN', 'LNA'), ('UMX', 'LNA'), ('URX', 'LNA'), ('UVX', 'LNA'),
    -- hexitol nucleic acid: a six-membered sugar, also with 3'-fluoro (FHNA)
    ('6HA', 'HNA'), ('6HC', 'HNA'), ('6HG', 'HNA'), ('6HT', 'HNA'), ('F3H', 'HNA'), ('F4H', 'HNA'),
    ('F5H', 'HNA'), ('F6H', 'HNA'),
    -- altritol nucleic acid: a hexitol with a 3'-OH
    ('A6A', 'ANA'), ('A6C', 'ANA'), ('A6G', 'ANA'), ('A6U', 'ANA'),
    -- glycol nucleic acid: a propylene glycol backbone
    ('8RJ', 'GNA'), ('ZAD', 'GNA'), ('ZCY', 'GNA'), ('ZDU', 'GNA'), ('ZGU', 'GNA'), ('ZHP', 'GNA'),
    -- threose nucleic acid: a four-carbon sugar
    ('TFT', 'TNA'),
    -- tricyclo-DNA: a 3'-5' ring
    ('EAN', 'tcDNA'), ('F4Q', 'tcDNA'), ('F7H', 'tcDNA'), ('TCJ', 'tcDNA'), ('TCY', 'tcDNA'),
    -- mirror image of the whole nucleotide, RNA and DNA (Spiegelmers)
    ('0A', 'L-RNA'), ('0C', 'L-RNA'), ('0DA', 'L-RNA'), ('0DC', 'L-RNA'), ('0DG', 'L-RNA'), ('0DT', 'L-RNA'),
    ('0G', 'L-RNA'), ('0U', 'L-RNA'), ('0U1', 'L-RNA'), ('HYJ', 'L-RNA'), ('OFC', 'L-RNA'),
    -- arabinose sugar: 2'-OH on the other face
    ('1RN', 'araNA'), ('1TW', 'araNA'), ('A5O', 'araNA'), ('CAR', 'araNA'), ('GAO', 'araNA'), ('T41', 'araNA'),
    ('UAR', 'araNA'),
    -- 2'-fluoro sugar, ribo and arabino (FANA)
    ('1FC', '2F'), ('2FE', '2F'), ('2FI', '2F'), ('7BG', '2F'), ('A1CAK', '2F'), ('A1ELZ', '2F'),
    ('A1MA9', '2F'), ('A5L', '2F'), ('AF2', '2F'), ('CFL', '2F'), ('CFZ', '2F'), ('EW3', '2F'),
    ('F2T', '2F'), ('FDG', '2F'), ('FMG', '2F'), ('GF2', '2F'), ('GFL', '2F'), ('OFC', '2F'),
    ('QRV', '2F'), ('T0P', '2F'), ('TAF', '2F'), ('U4M', '2F'), ('U5M', '2F'), ('U7B', '2F'),
    ('UF2', '2F'), ('UFB', '2F'), ('UFT', '2F'), ('XFC', '2F'),
    -- 2'-O-methoxyethyl sugar
    ('6OP', 'MOE'), ('A44', 'MOE'), ('C43', 'MOE'), ('C5L', 'MOE'), ('G2L', 'MOE'), ('G48', 'MOE'),
    ('K2F', 'MOE'), ('K39', 'MOE'), ('N7X', 'MOE'), ('T39', 'MOE'), ('U36', 'MOE'),
    -- phosphorothioate: a sulfur in place of a non-bridging phosphate oxygen
    ('1SC', 'PS'), ('2SG', 'PS'), ('6NW', 'PS'), ('6OO', 'PS'), ('73W', 'PS'), ('A1CAK', 'PS'),
    ('AS', 'PS'), ('C2S', 'PS'), ('C7R', 'PS'), ('C7S', 'PS'), ('F2T', 'PS'), ('G2S', 'PS'),
    ('G46', 'PS'), ('GS', 'PS'), ('K2F', 'PS'), ('K39', 'PS'), ('N7X', 'PS'), ('OKN', 'PS'),
    ('OKQ', 'PS'), ('OKT', 'PS'), ('PST', 'PS'), ('RFJ', 'PS'), ('SC', 'PS'), ('SRA', 'PS'),
    ('SSU', 'PS'), ('T2S', 'PS'), ('U37', 'PS'), ('UPS', 'PS'), ('YA4', 'PS');

COMMENT ON TABLE analog_residue IS
    'Residue codes of nucleic acid analogs and the families each belongs to (one row each). '
    'The family values match ANALOGS in filters.js. See db/migrations/018 and 030.';

-- Only an entry holding an analog code, before or now, can change. Asking every entry took
-- minutes on the 54 million residues; finding these first takes about 3 s (443 entries).
UPDATE entry SET analog_families = analog_families_of(id)
 WHERE analog_families <> '{}'
    OR id IN (SELECT eps.entry_id FROM entity_poly_seq eps
               WHERE eps.mon_id IN (SELECT comp_id FROM analog_residue));

ANALYZE entry;
