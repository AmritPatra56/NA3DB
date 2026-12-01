// Lists residue codes in the loaded chains whose name points to a changed sugar or
// backbone and that have no analog family yet (db/migrations/018). Run about twice a
// year, read the list against nakb.org/modifiednt.html, and add real analogs in a new
// migration that inserts into analog_residue and re-runs the UPDATE of migration 018.
// Run: node --env-file-if-exists=.env db/review_analogs.mjs

import { query, close } from "../db.js";

// Words in chem_comp.name that mean the sugar or backbone, not only the base, changed.
// Mirror-image residues are found by their type (L-RNA linking), not by name.
const HINTS = ["AMINOETHYLGLYCINE", "BICYCLO", "ANHYDRO", "DIHYDROXYPROPYL", "ARABINO",
               "FLUORO", "METHOXYETHYL", "METHYOXYETHYL", "THIOPHOSPH", "PHOSPHOROTHIOATE",
               "MORPHOLINO", "THREOFURANOSYL", "CYCLOPROPA", "BORANO"];

let rows = (await query(`
    SELECT cc.id, cc.type, cc.name, count(DISTINCT eps.entry_id)::int AS entries
      FROM entity_poly_seq eps
      JOIN chem_comp cc ON cc.id = eps.mon_id
     WHERE (cc.type ILIKE '%DNA%' OR cc.type ILIKE '%RNA%' OR cc.type = 'peptide-like')
       AND (cc.name ILIKE ANY ($1) OR cc.type ILIKE 'L-%')
       AND NOT EXISTS (SELECT 1 FROM analog_residue a WHERE a.comp_id = cc.id)
     GROUP BY cc.id, cc.type, cc.name
     ORDER BY entries DESC, cc.id`, [HINTS.map((h) => `%${h}%`)])).rows;

if (rows.length === 0) console.log("No new sugar or backbone codes. Nothing to add.");
for (const r of rows) console.log(`${r.id}\t${r.entries} entries\t${r.type}\t${r.name}`);
await close();
