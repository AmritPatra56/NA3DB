import { test, expect } from "vitest";
import { answerRow, toggleTick, picksOf, boxRows, joinWord, dropAnswer, withoutChip, removalWays, heldFilter } from "../src/answers.js";

const browse = [{ rows: [
  { label: "Modified", url: "/search?modification=yes", no_url: "/search?modification=no", say_no: "No modified",
    options: [{ label: "PSU", url: "/search?nonstandard_residue=PSU" }, { label: "5MC", url: "/search?nonstandard_residue=5MC", say: "5-methyl C" }] },
  { label: "Ligand", url: "/search?has_ligand=yes", no_url: "/search?has_ligand=no", say_yes: "Has a ligand", options: [] },
] }];

test("pressing the answer on turns the row off; leaving Yes drops its ticks", () => {
  let a = answerRow({}, "Modified", "yes");
  expect(a).toEqual({ Modified: { answer: "yes", ticked: [] } });
  a = toggleTick(a, "Modified", "PSU");
  expect(answerRow(a, "Modified", "no")).toEqual({ Modified: { answer: "no", ticked: [] } });
  expect(answerRow(a, "Modified", "yes")).toEqual({});
});

test("ticking and unticking keeps the rest", () => {
  let a = toggleTick({}, "Modified", "PSU");
  a = toggleTick(a, "Modified", "5MC");
  expect(a.Modified.ticked).toEqual(["PSU", "5MC"]);
  expect(toggleTick(a, "Modified", "PSU").Modified.ticked).toEqual(["5MC"]);
});

test("picks come in page order; ticks ask their options, in row order", () => {
  expect(picksOf(browse, {})).toEqual([]);
  expect(picksOf(browse, { Ligand: { answer: "yes", ticked: [] }, Modified: { answer: "no", ticked: [] } })).toEqual([
    { key: "modification", values: ["no"], label: "No modified" },
    { key: "has_ligand", values: ["yes"], label: "Has a ligand" },
  ]);
  expect(picksOf(browse, { Modified: { answer: "yes", ticked: ["5MC", "PSU"] } })).toEqual([
    { key: "nonstandard_residue", values: ["PSU"], label: "PSU" },
    { key: "nonstandard_residue", values: ["5MC"], label: "5-methyl C" },
  ]);
  expect(picksOf(browse, { Modified: { answer: "yes", ticked: [] } })).toEqual([{ key: "modification", values: ["yes"], label: "Modified" }]);
});

const cards = [
  { area: "made", rows: [
    { label: "DNA", url: "/search?has_dna=With", no_url: "/search?has_dna=Without", options: [] },
    { label: "RNA", url: "/search?has_rna=With", no_url: "/search?has_rna=Without", options: [] }] },
  { area: "from", rows: [
    { label: "Bacteria", url: "/search?source_organism=Bacteria", no_url: "/search?not_source_organism=Bacteria", options: [] }] },
  { area: "bound", rows: [
    { label: "Ions", url: "/search?has_ion=With", no_url: "/search?has_ion=Without",
      options: [{ label: "MG", url: "/search?ion=MG" }, { label: "ZN", url: "/search?ion=ZN" }] }] },
];

test("the box keeps one row per question in card order, dropdown picks in their card's row (25.8)", () => {
  const rows = boxRows(cards, { RNA: { answer: "no", ticked: [] }, DNA: { answer: "yes", ticked: [] }, Bacteria: { answer: "yes", ticked: [] } },
                       { na_sequence: { label: "CGCG" }, source_organism: { label: "Homo sapiens" } });
  expect(rows.map((r) => [r.area, r.chips.map((c) => (c.not ? "not " : "") + c.text)])).toEqual([
    ["made", ["DNA", "not RNA"]], ["from", ["Bacteria", "Homo sapiens"]], ["sequence", ["CGCG"]]]);
  expect(boxRows(cards, {}, {})).toEqual([]);
});

test("the word before a chip says either, both or not (25.8)", () => {
  const [made, from] = boxRows(cards, { DNA: { answer: "yes", ticked: [] }, RNA: { answer: "no", ticked: [] },
                                       Bacteria: { answer: "yes", ticked: [] } }, { source_organism: { label: "Homo sapiens" } });
  expect(made.chips.map((c, i) => joinWord(made.chips[i - 1], c))).toEqual(["", "but not"]);
  expect(from.chips.map((c, i) => joinWord(from.chips[i - 1], c))).toEqual(["", "or"]);
  const no = { not: true, key: "not_source_organism" };
  expect([joinWord(undefined, no), joinWord(no, no), joinWord(no, { key: "x" })]).toEqual(["not", "and not", "and"]);
});

test("a chip's × takes back its answer; the last tick takes the row (25.8)", () => {
  const a = { Ions: { answer: "yes", ticked: ["MG", "ZN"] }, DNA: { answer: "no", ticked: [] } };
  expect(dropAnswer(a, "Ions", "MG")).toEqual({ Ions: { answer: "yes", ticked: ["ZN"] }, DNA: a.DNA });
  expect(dropAnswer({ Ions: { answer: "yes", ticked: ["ZN"] } }, "Ions", "ZN")).toEqual({});
  expect(dropAnswer(a, "DNA")).toEqual({ Ions: a.Ions });
});

test("each way out of no matches takes one pick, or the words, away (25.8)", () => {
  const answers = { DNA: { answer: "yes", ticked: [] } };
  const held = { ligand: { label: "MG", value: "MG" } };
  const rows = boxRows(cards, answers, held);
  expect(withoutChip(answers, held, rows[1].chips[0])).toEqual({ answers, held: {} });
  const ways = removalWays(rows, answers, held, "Steitz", (a, h, w) => [Object.keys(a), Object.keys(h), w].join("|"));
  expect(ways.map((w) => [w.chip.text, w.query])).toEqual([
    ["DNA", "|ligand|Steitz"], ["MG", "DNA||Steitz"], ["“Steitz”", "DNA|ligand|"]]);
});

test("rows with no card follow the cards in a fixed order, whatever was picked first (25.8)", () => {
  const held = { assigned_ntc: { label: "BB00" }, author: { label: "Steitz, T.A." }, entity_name: { label: "tRNA" } };
  expect(boxRows(cards, { DNA: { answer: "yes", ticked: [] } }, held).map((r) => r.area)).toEqual(["made", "molecule", "author", "ntc"]);
});

test("a picked entry ID is held as Entry ID, a phrase is not held", () => {
  expect(heldFilter({ kind: "entries", value: "9CFN", label: "9CFN" })).toBe("entry_id");
  expect(heldFilter({ kind: "authors", value: "Steitz" })).toBe("author");
  expect(heldFilter({ kind: "ligands", filter: "ligand", value: "MG" })).toBe("ligand");
  expect(heldFilter({ kind: "phrases", value: "ribosome" })).toBe(null);
  const rows = boxRows([], {}, { entry_id: { label: "9CFN", value: "9CFN" } });
  expect(rows.map((r) => [r.area, r.chips[0].text])).toEqual([["id", "9CFN"]]);
});
