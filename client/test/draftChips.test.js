import { test, expect } from "vitest";
import { settledFilters, notApplied } from "../src/draftChips.js";

const dna = { key: "has_dna", value: "With DNA", text: "DNA: With DNA" };
const water = { key: "has_water", value: "Without water", text: "Water: Without water" };
const xray = { key: "experimental_method", value: "X-RAY DIFFRACTION", text: "Experimental method: X-ray" };

test("names picks ticked or taken off but not applied yet (25.8)", () => {
  expect(notApplied([dna], [dna, xray])).toBe("X-ray");
  expect(notApplied([dna, water], [xray])).toBe("X-ray · taken off DNA, not water");
  expect(notApplied([dna], [dna])).toBe("");
});

test("a field being typed in keeps its applied value", () => {
  expect(settledFilters({ ligand: "M", has_dna: ["With DNA"] }, {}, "ligand")).toEqual({ has_dna: ["With DNA"] });
  expect(settledFilters({ ligand: "MN" }, { ligand: "MG" }, "ligand")).toEqual({ ligand: "MG" });
  expect(settledFilters({ ligand: "MN" }, { ligand: "MG" }, null)).toEqual({ ligand: "MN" });
});
