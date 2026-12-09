// The overview in two columns (visual identity, section 6, as the user chose it):
// the title alone, then how it was measured on the left and what it contains on the right.
export const OVERVIEW_LEFT = ["method", "resolution", "r_work", "r_free", "deposition_date", "published"];
export const OVERVIEW_RIGHT = ["polymer_type", "chain_count", "residue_count", "nucleotide_count", "atom_count", "all_authors"];

// Rows in the order of each column; a row the lists do not name goes to the end of the right one.
export function overviewColumns(rows) {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const pick = (keys) => keys.map((k) => byKey.get(k)).filter(Boolean);
  const placed = new Set(["title", ...OVERVIEW_LEFT, ...OVERVIEW_RIGHT]);
  return {
    title: byKey.get("title") ?? null,
    left: pick(OVERVIEW_LEFT),
    right: [...pick(OVERVIEW_RIGHT), ...rows.filter((r) => !placed.has(r.key))],
  };
}
