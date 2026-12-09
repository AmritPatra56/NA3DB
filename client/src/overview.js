// The overview (visual identity, section 6, as the user chose it): the title alone,
// then how it was measured and what it contains, split evenly into two columns,
// then Authors beside Published. No column is ever left with a gap.
export const OVERVIEW_ORDER = ["method", "resolution", "r_work", "r_free", "deposition_date",
  "polymer_type", "chain_count", "residue_count", "nucleotide_count", "atom_count"];

// An even list keeps Authors | Published as the last row. An odd one (NMR, X-ray without
// R-work) takes Published into the columns and gives Authors the full width below.
// A row the order does not name goes after the contents.
export function overviewColumns(rows) {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const authors = byKey.get("all_authors") ?? null;
  const published = byKey.get("published") ?? null;
  const known = new Set(["title", "all_authors", "published", ...OVERVIEW_ORDER]);
  const list = [...OVERVIEW_ORDER.map((k) => byKey.get(k)).filter(Boolean),
                ...rows.filter((r) => !known.has(r.key))];
  let pair = [];
  let wide = null;
  if (authors && published && list.length % 2 === 0) pair = [authors, published];
  else {
    if (published) list.push(published);
    if (authors) list.push(authors);
    if (list.length % 2) wide = authors ?? list.at(-1);
    if (wide) list.splice(list.indexOf(wide), 1);
  }
  const half = list.length / 2;
  return { title: byKey.get("title") ?? null, left: list.slice(0, half), right: list.slice(half), pair, wide };
}
