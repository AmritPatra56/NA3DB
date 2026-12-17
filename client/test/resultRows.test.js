import { test, expect } from "vitest";
import { resultChip, resultRows, partOf, rowsLine, picksLine } from "../src/resultRows.js";

test("results chips go to the home rows, with the row name said once (25.8)", () => {
  const rows = resultRows([
    { key: "q", value: "ribosome", text: "“ribosome”" },
    { key: "entity_name", value: "tRNA", text: "Entity name: tRNA" },
    { key: "has_rna", value: "With RNA", text: "RNA: With RNA" },
    { key: "not_source_organism", value: "Eukaryota", text: "Source organism: not Eukaryota" },
    { key: "ligand", value: "MG", text: "Ligand: MG" },
  ]);
  expect(rows.map((r) => [r.area, r.chips.map((c) => (c.not ? "not " : "") + c.text)])).toEqual([
    ["made", ["RNA"]], ["from", ["not Eukaryota"]], ["bound", ["MG"]], ["molecule", ["tRNA"]], ["words", ["“ribosome”"]],
  ]);
});

test("a Without pill is a not chip; a secondary filter keeps its name", () => {
  expect(resultChip({ key: "has_water", value: "Without water", text: "Water: Without water" }))
    .toMatchObject({ text: "water", not: true, area: "bound" });
  expect(resultChip({ key: "taxonomy_id", value: "9606", text: "Taxonomy ID: 9606" }))
    .toMatchObject({ text: "Taxonomy ID: 9606", not: false, area: "from" });
  expect(resultChip({ key: "resolution_max", value: "2.5", text: "Resolution (Å) ≤ 2.5" }))
    .toMatchObject({ text: "Resolution (Å) ≤ 2.5", area: "resolution" });
});

test("typed words each get their own key, so they join with and", () => {
  const [row] = resultRows([{ key: "q", value: "a", text: "“a”" }, { key: "q", value: "b", text: "“b”" }]);
  expect(row.chips[0].key).not.toBe(row.chips[1].key);
});

test("a history piece names the row before a bare value", () => {
  const [made, from, words] = resultRows([
    { key: "has_rna", value: "With RNA", text: "RNA: With RNA" },
    { key: "taxonomy_id", value: "9606", text: "Taxonomy ID: 9606" },
    { key: "q", value: "x", text: "“x”" },
  ]);
  expect([made, from, words].map((r) => partOf(r.chips[0]))).toEqual(["Made of RNA", "Taxonomy ID: 9606", "“x”"]);
});

test("stuck at the top, the rows fold to one line with how many more (25.10)", () => {
  const chips = [
    { key: "has_dna", value: "With DNA", text: "DNA: With DNA" },
    { key: "source_organism", value: "Homo sapiens", text: "Source organism: Homo sapiens" },
    { key: "has_water", value: "Without water", text: "Water: Without water" },
  ];
  expect(rowsLine(chips)).toEqual({ text: "Made of DNA · From Homo sapiens", more: 1 });
  expect(picksLine(3, 1234)).toBe("3 picks · 1,234 entries");
  expect(picksLine(1, 1)).toBe("1 pick · 1 entry");
});
