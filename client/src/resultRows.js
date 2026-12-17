import { BOX_ROW_NAMES } from "./constants.js";

// The picks of Full search in the same rows as the home page box (25.8): one row per
// question, in home order, the row name said once instead of on every chip.
const AREA = {
  has_dna: "made", has_rna: "made", has_protein: "made", polymer_type: "made",
  source_organism: "from", taxonomy_id: "from", source_kind: "from", synthetic: "from", expression_host: "from",
  experimental_method: "method",
  modification: "modified", analog: "modified", nonstandard_residue: "modified", monomer_flag: "modified",
  has_ion: "bound", has_ligand: "bound", ligand: "bound", has_water: "bound",
  entity_name: "molecule", author_name: "author", na_sequence: "sequence", assigned_ntc: "ntc",
  xray_resolution_min: "resolution", xray_resolution_max: "resolution", em_resolution_min: "resolution",
  em_resolution_max: "resolution", resolution_min: "resolution", resolution_max: "resolution",
  confal_min: "scores", confal_max: "scores", napasco_min: "scores", napasco_max: "scores",
  entry_id: "id", q: "words",
};
const ORDER = ["made", "from", "method", "modified", "bound", "molecule", "author", "sequence", "ntc",
               "resolution", "scores", "id", "other", "words"];
// Where the row name says it all, the chip shows only the value.
const VALUE_ONLY = new Set(["has_dna", "has_rna", "has_protein", "has_ion", "has_ligand", "has_water",
  "source_organism", "experimental_method", "nonstandard_residue", "ligand", "entity_name", "author_name",
  "na_sequence", "assigned_ntc", "entry_id", "q"]);
const HAS = /^With(out)? /;

export function resultChip(chip) {
  const base = chip.key.replace(/^not_/, "");
  const cut = chip.text.indexOf(": ");
  const name = cut < 0 ? "" : chip.text.slice(0, cut);
  let value = (cut < 0 ? chip.text : chip.text.slice(cut + 2)).replace(/^not /i, "");
  let not = chip.key !== base || (cut < 0 && /^Not /.test(chip.text));
  if (base.startsWith("has_") && HAS.test(value)) {
    not = not !== value.startsWith("Without");
    value = value.replace(HAS, "");
  }
  const bare = VALUE_ONLY.has(base) || !name;
  const text = bare ? value : `${name}: ${value}`;
  // Typed words must all match, so each is its own key and joins with "and".
  return { ...chip, id: chip.key + "\n" + chip.value, text, not, key: base === "q" ? "q\n" + chip.value : base,
           area: AREA[base] ?? "other", bare, source: chip };
}

// One piece of a history step's label (19.23): the row name before a bare value, "Made of RNA".
export function partOf(chip) {
  const value = (chip.not ? "not " : "") + chip.text;
  return chip.bare && chip.area !== "words" ? `${BOX_ROW_NAMES[chip.area]} ${value}` : value;
}

export function resultRows(chips) {
  const rows = new Map(ORDER.map((area) => [area, []]));
  for (const chip of chips.map(resultChip)) rows.get(chip.area).push(chip);
  return [...rows].filter(([, list]) => list.length).map(([area, list]) => ({ area, chips: list }));
}

// The rows folded to one line while the box is stuck at the top (25.10): the first picks with
// their row names, then how many more.
export function rowsLine(chips, shown = 2) {
  const parts = resultRows(chips).flatMap((row) => row.chips.map(partOf));
  return { text: parts.slice(0, shown).join(" · "), more: Math.max(0, parts.length - shown) };
}

const plural = (n, one, many) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
export const picksLine = (picks, entries) =>
  [plural(picks, "pick", "picks"), entries == null ? null : plural(entries, "entry", "entries")].filter(Boolean).join(" · ");
