-- 034: the five pair numbers on each search card, stored per entry (24.3).
--
-- Strands, nucleotides, pairs drawn, modified nucleotides and Watson-Crick pairs. The
-- server worked them out per card from the entry's contents, residues, pairs and
-- assemblies (card_numbers.js) and kept them an hour in memory: a cold page of 100
-- ribosomes took 28.7 s on the full archive. The arcs are drawn in JavaScript, so
-- db/fill_card_numbers.mjs fills this table after a load; the server still works an
-- entry out itself while its row is missing.
--
-- A row of nulls is an entry with nothing to draw. A --reload removes the row with the
-- entry; reloading NApair pairs leaves it stale, so fill again with --all after that.

CREATE TABLE card_numbers (
    entry_id    varchar PRIMARY KEY REFERENCES entry (id) ON DELETE CASCADE,
    strands     int,
    nucleotides int,
    pairs       int,
    modified    int,
    wc          int
);

COMMENT ON TABLE card_numbers IS
    'Pair numbers on each search card. Derived, filled by db/fill_card_numbers.mjs. See db/migrations/034.';
