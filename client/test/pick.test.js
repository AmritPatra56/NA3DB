import { test, expect } from "vitest";
import { pickQuery, pickUrl, pickWords, boxUrl } from "../src/pick.js";

const row = (key, values, label) => ({ key, values, label });
const DNA = row("polymer_type", ["DNA"], "DNA");
const RNA = row("polymer_type", ["RNA"], "RNA");
const XRAY = row("experimental_method", ["X-RAY DIFFRACTION"], "X-ray");
const NMR = row("experimental_method", ["SOLUTION NMR", "SOLID-STATE NMR"], "NMR");
const NOT_BACT = row("not_source_organism", ["Bacteria"], "Bacteria");

test("picks of one key merge, each value once; other keys stay apart", () => {
  expect([...pickQuery([DNA, XRAY, RNA, NMR])]).toEqual([
    ["polymer_type", ["DNA", "RNA"]],
    ["experimental_method", ["X-RAY DIFFRACTION", "SOLUTION NMR", "SOLID-STATE NMR"]],
  ]);
  expect([...pickQuery([DNA, DNA])]).toEqual([["polymer_type", ["DNA"]]]);
});

test("the address runs the box and the picks together", () => {
  expect(pickUrl("", "tRNA", [DNA, RNA, XRAY])).toBe("q=tRNA&polymer_type=DNA%2CRNA&experimental_method=X-RAY+DIFFRACTION");
  expect(pickUrl("panel=open", "t", [NOT_BACT])).toBe("panel=open&not_source_organism=Bacteria");
  expect(pickUrl("panel=open", "ribosome", [])).toBe("panel=open&q=ribosome"); // Full search with text only (10.12)
  expect(pickUrl("", "", [DNA], { polymer_type: "DNA" })).toBe("polymer_type=DNA");
  expect(pickUrl("", "", [], { ligand: "MG" })).toBe("ligand=MG");
});

test("the count in words", () => {
  expect(pickWords(0)).toBe("No structures match");
  expect(pickWords(1)).toBe("1 structure");
  expect(pickWords(1489)).toBe("1,489 structures");
});

test("the home box address: held picks are filters, an author is searched by exact name first (25.8)", () => {
  const held = { entity_name: { value: "tRNA" }, author: { value: "\"Steitz, T.A.\"" } };
  expect(boxUrl("", "loop", [DNA], held)).toBe("q=%22Steitz%2C+T.A.%22+loop&polymer_type=DNA&entity_name=tRNA");
  expect(boxUrl("", "", [], { assigned_ntc: { value: "BB00" } })).toBe("assigned_ntc=BB00");
});
