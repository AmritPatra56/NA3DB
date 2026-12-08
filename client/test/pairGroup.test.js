import { test, expect } from "vitest";
import { groupMembers, groupLine, groupTitle, litOf, samePick } from "../src/pairGroup.js";
import { bandRuns, chainOptions, columnKey, columnKeys, litColumns } from "../src/lbn.js";

const row = (ends, family, group, rating, pair = "G1 – C2") => ({ chain: "B", pair, family, group, rating, ends });
const rows = [
  row(["A 1", "A 9"], "cWW", "gc", "preferred"),
  row(["A 2", "A 8"], "cWW", "au", "of_concern"),
  row(["A 3", "A 7"], "tWH", "nc", "of_concern"),
  row(["A 4", "A 6"], "cWW", "nc", "preferred"),
];
const unpaired = [{ at: "A 5", chain: "B", res: "U5" }];
const bar = [{ kind: "gc", label: "cWW G–C" }, { kind: "nc", label: "Others" }];

test("each kind of count picks its own pairs", () => {
  expect(groupMembers({ by: "bar", key: "nc" }, rows, unpaired).rows).toHaveLength(2);
  expect(groupMembers({ by: "rating", key: "of_concern" }, rows, unpaired).rows.map((r) => r.family)).toEqual(["cWW", "tWH"]);
  expect(groupMembers({ by: "family", key: "cWW" }, rows, unpaired).rows, "a family chip is one of the Others").toEqual([rows[3]]);
  expect(groupMembers({ by: "unpaired" }, rows, unpaired)).toEqual({ rows: [], bases: unpaired });
  const twice = { ...rows[0], ratings: ["preferred", "not_applicable"] };
  expect(groupMembers({ by: "rating", key: "not_applicable" }, [twice], []).rows, "1B23 C16–C59: both its ratings count").toEqual([twice]);
});

test("the views light the ends and the pairs", () => {
  const lit = litOf(groupMembers({ by: "rating", key: "of_concern" }, rows, unpaired));
  expect([...lit.ends].sort()).toEqual(["A 2", "A 3", "A 7", "A 8"]);
  expect([...lit.pairs]).toEqual(["A 2|A 8", "A 3|A 7"]);
  expect([...litOf({ rows: [], bases: unpaired }).ends]).toEqual(["A 5"]);
});

test("the line names the group in plain words", () => {
  expect(groupTitle({ by: "rating" }, 5, "of concern")).toBe("5 pairs rated of concern");
  expect(groupTitle({ by: "bar" }, 1, "cWW G–C")).toBe("1 cWW G–C pair");
  expect(groupTitle({ by: "unpaired" }, 1234, "")).toBe("1,234 unpaired nucleotides");
  expect(groupTitle({ by: "bar", key: "nc" }, 9, "Others")).toBe("9 other pairs");
  expect(groupTitle({ by: "rating" }, 13, "preferred", 1), "an ensemble's counts cover every model").toBe("13 pairs rated preferred in model 1");
  const line = groupLine({ by: "bar", key: "gc" }, groupMembers({ by: "bar", key: "gc" }, rows, unpaired), bar, true);
  expect(line).toMatchObject({ title: "1 cWW G–C pair", items: [{ name: "G1–C2", row: rows[0] }] });
  expect(groupLine({ by: "unpaired" }, { rows: [], bases: unpaired }, bar, false).items[0].name).toBe("B U5");
});

test("picking the same count again is the same pick", () => {
  expect(samePick({ by: "bar", key: "gc" }, { by: "bar", key: "gc" })).toBe(true);
  expect(samePick({ by: "bar", key: "gc" }, { by: "rating", key: "gc" })).toBe(false);
  expect(samePick(null, { by: "unpaired" })).toBe(false);
});

const map = { seq: "GGA&UCC", shown: ["A", "B"], cols: [[0, 1, 1, 0, 1], [0, 2, 1, 0, 2], [0, 3, 1, 0, 3], null, [0, 1, 1, 0, 1], null, [0, 3, 1, 0, 3]] };

test("columnKeys gives every column's key in one pass", () => {
  expect(columnKeys(map)).toEqual(map.cols.map((c, i) => (c ? columnKey(map, i) : null)));
});

test("a row keeps the brackets of lit pairs and fades the rest", () => {
  const keys = columnKeys(map);
  const r = { pairs: [[0, 6], [1, 4]] };
  expect([...litColumns(r, keys, new Set(["A 1|B 3"]))]).toEqual([0, 6]);
  expect(bandRuns("((.&).)", r, () => null, new Set([0, 6])).map((x) => [x.text, x.faded]))
    .toEqual([["(", false], ["(.&).", true], [")", false]]);
});

test("the 1D Chain box: all chains, then each one; a pin's set shows while open", () => {
  const map = { strands: [{ key: "A", name: "A" }, { key: "B", name: "B" }], shown: ["A", "B"] };
  expect(chainOptions(map, "").map((o) => o.text)).toEqual(["All chains", "A", "B"]);
  const big = { strands: Array.from({ length: 9 }, (_, n) => ({ key: `S${n}`, name: `1${n}` })), shown: ["S0", "S3"] };
  expect(chainOptions(big, "")[0].text).toBe("Linked chains, up to 8");
  expect(chainOptions(big, "set")[1]).toEqual({ value: "set", text: "10, 13" });
});
