import { number } from "./format.js";

export const METHOD_LABELS = {
  "X-RAY DIFFRACTION": "X-ray",
  "ELECTRON MICROSCOPY": "EM",
  "SOLID-STATE NMR": "Solid NMR",
  "SOLUTION NMR": "NMR",
  "NEUTRON DIFFRACTION": "Neutron",
  "ELECTRON CRYSTALLOGRAPHY": "Electron cryst.",
  "POWDER DIFFRACTION": "Powder",
  "FIBER DIFFRACTION": "Fiber",
  "SOLUTION SCATTERING": "Scattering",
  "EPR": "EPR",
  "FLUORESCENCE TRANSFER": "FRET",
  "INFRARED SPECTROSCOPY": "IR",
  "THEORETICAL MODEL": "Model",
};

export const methodLabel = (method) => METHOD_LABELS[method] || method;
export const resolutionText = (r) => (r == null ? null : Number(r).toFixed(2) + "\u00a0Å");
export const yearOf = (date) => (date ? String(date).slice(0, 4) : "");

const CARD_HEAD = new Set(["title", "method", "deposition_date", "resolution", "polymer_type", "confal_score", "napasco_score"]);

export function cardParts(entry) {
  const a = entry.arcs;
  const field = (key) => entry.card.find((row) => row.key === key)?.value ?? "";
  // Up front on every card so a confal sort can be read at a glance (10.15); the server sends it formatted.
  const confal = field("confal_score");
  const napasco = field("napasco_score");
  const method = methodLabel(entry.method);
  const resolution = resolutionText(entry.resolution);
  const year = yearOf(entry.deposition_date);

  const facts = [
    ["Method", [method, resolution].filter(Boolean).join(" · ")],
    ["Deposited", year || null],
    ["Nucleotides", a ? number(a.nucleotides) : null],
    ["Base pairs", a ? { n: number(a.pairs), wc: number(a.wc) } : "None annotated"],
    ["Modified", a ? number(a.modified) : null],
    ["Strands", a ? number(a.strands) : null],
    ["Confal score", confal || null],
    ["NAPASCO_G", napasco || null],
  ].filter(([, value]) => value);

  const authors = field("all_authors").split(/,\s*(?=[^,]+,)/);
  const first = authors[0] ? authors[0].replace(/,\s*/, " ").replace(/\.$/, "") + (authors.length > 1 ? " et al." : "") : "";
  const brief = [first, field("published"), field("source_organism").replace(/;\s*/g, ", ")].filter(Boolean).join(" · ");
  const residues = field("nonstandard_residue").split(/,\s*/).filter(Boolean);
  const ligands = field("ligands").split(/,\s*/).filter(Boolean).length;
  const nums = a ? [["nt", a.nucleotides], ["pairs", a.pairs], ["WC", a.wc], ["modified", a.modified]] : [];

  return {
    when: [[method, resolution].filter(Boolean).join(" "), year].filter(Boolean).join(" · "),
    facts,
    nums: [...nums.map(([label, n]) => [label, number(n)]), ...(confal ? [["confal", confal]] : []),
           ...(napasco ? [["napasco", napasco]] : [])],
    brief,
    residues,
    ligandChip: ligands ? `+${ligands} ligand${ligands === 1 ? "" : "s"}` : "",
    rows: entry.card.filter((row) => !CARD_HEAD.has(row.key) || row.searched),
  };
}

export const entryHref = (id) => "/structure/" + encodeURIComponent(id);
// Explore in 3D (25.15): the structure page on the 3D model alone.
export const threeDHref = (id) => entryHref(id) + "?view=3d";
export const THREE_D_ONLY = { views: "3d" };

export function lineParts(entry) {
  return {
    method: methodLabel(entry.method),
    resolution: entry.resolution === null ? "" : resolutionText(entry.resolution),
    date: entry.deposition_date ?? "",
  };
}

export function tileFacts(entry) {
  return [methodLabel(entry.method), resolutionText(entry.resolution), yearOf(entry.deposition_date) || null]
    .filter(Boolean).join(" · ");
}
