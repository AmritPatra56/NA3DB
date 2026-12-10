import { test, expect } from "vitest";
import { baseGroups, groupsWith } from "../src/baseGroups.js";
import { groupMembers, groupLine, litOf } from "../src/pairGroup.js";

const row = (pair, ends, chain = "B") => ({ chain, pair, family: "cWW", ends });

test("1EUY: U908 pairs with A914, A921 and A947, A914 with A921: one group of 4 bases, 4 pairs", () => {
  const rows = [
    row("G902 – C971", ["A 2", "A 69"]),
    row("U908 – A914", ["A 8", "A 14"]),
    row("A914 – A921", ["A 14", "A 20"]),
    row("A921 – U908", ["A 20", "A 8"]),
    row("A947 – U908", ["A 45", "A 8"]),
  ];
  const groups = baseGroups(rows);
  expect(groups).toHaveLength(1);
  expect(groups[0].bases).toEqual(["A 8", "A 14", "A 20", "A 45"]);
  expect(groups[0].names).toEqual(["U908", "A914", "A921", "A947"]);
  expect(groups[0].rows).toHaveLength(4);
});

test("a G-tetrad ring comes out by itself", () => {
  const rows = [row("G1 – G5", ["A 1", "A 5"]), row("G5 – G9", ["A 5", "A 9"]), row("G9 – G13", ["A 9", "A 13"]), row("G13 – G1", ["A 13", "A 1"])];
  const [g] = baseGroups(rows);
  expect([g.bases.length, g.rows.length]).toEqual([4, 4]);
});

test("two triples that share a base merge; separate ones stay apart", () => {
  const rows = [
    row("A1 – U10", ["A 1", "A 10"]), row("A1 – G20", ["A 1", "A 20"]),
    row("G20 – C30", ["A 20", "A 30"]),
    row("C40 – G50", ["A 40", "A 50"]), row("C40 – G60", ["A 40", "A 60"]),
  ];
  expect(baseGroups(rows).map((g) => g.bases)).toEqual([["A 1", "A 10", "A 20", "A 30"], ["A 40", "A 50", "A 60"]]);
});

test("plain pairs make no group; names carry the chain across chains", () => {
  expect(baseGroups([row("G1 – C9", ["A 1", "A 9"]), row("G2 – C8", ["A 2", "A 8"])])).toEqual([]);
  const rows = [row("A1013 – C81", ["A 1012", "B 81"], "0 / 9"), row("A1013 – G5", ["A 1012", "A 5"], "0")];
  expect(baseGroups(rows, false)[0].names).toEqual(["0 G5", "0 A1013", "9 C81"]);
  expect(baseGroups(rows, false)[0].text).toBe("0 G5 0 A1013 9 C81");
  const one = [row("A1 – U10", ["A 1", "A 10"], "1A"), row("A1 – G20", ["A 1", "A 20"], "1A")];
  expect(baseGroups(one, false)[0].text, "one chain is named once").toBe("1A: A1 U10 G20");
  expect(baseGroups(rows, false)[0].chains, "chain names shown in the text: no extra tag").toEqual([]);
});

test("a picked group lights its pairs and reads as one line", () => {
  const rows = [row("U908 – A914", ["A 8", "A 14"]), row("A914 – A921", ["A 14", "A 20"]), row("A921 – U908", ["A 20", "A 8"]), row("G1 – C9", ["A 1", "A 9"])];
  const members = groupMembers({ by: "multi", key: "A 8" }, rows, []);
  expect(members.rows).toHaveLength(3);
  expect(groupLine({ by: "multi", key: "A 8" }, members, [], true, 2).title).toBe("Group of 3 bases, 3 pairs in model 2");
});

test("9CFN: the same group in two chains is one entry, lit in both", () => {
  const rows = ["A", "B"].flatMap((c) => [
    row("A13 – C16", [`${c} 13`, `${c} 16`], c), row("A13 – G52", [`${c} 13`, `${c} 52`], c),
  ]);
  const groups = baseGroups(rows, true);
  expect(groups).toHaveLength(1);
  expect(groups[0].chains).toEqual(["A", "B"]);
  expect(groups[0].rows).toHaveLength(4);
  const members = groupMembers({ by: "multi", key: groups[0].key }, rows, []);
  expect(groupLine({ by: "multi", key: groups[0].key }, members, [], true).title).toBe("Group of 3 bases, 2 pairs, in chains A and B");
  expect(groupLine({ by: "multi", key: groups[0].key }, members, [], true).items.map((i) => i.name), "each chain named").toEqual(["A A13–C16", "A A13–G52", "B A13–C16", "B A13–G52"]);
});

test("the biggest group comes first", () => {
  const rows = [row("A1 – U10", ["A 1", "A 10"]), row("A1 – G20", ["A 1", "A 20"]),
    row("C40 – G50", ["A 40", "A 50"]), row("C40 – G60", ["A 40", "A 60"]), row("G60 – C70", ["A 60", "A 70"])];
  expect(baseGroups(rows).map((g) => g.size)).toEqual([4, 3]);
});

test("find base keeps the groups holding it", () => {
  const groups = [{ names: ["A5", "U25", "G26"] }, { names: ["A13", "C16", "G52"] }];
  expect(groupsWith(groups, "g26")).toEqual([groups[0]]);
  expect(groupsWith(groups, "A1")).toEqual([groups[1]]);
  expect(groupsWith(groups, " ")).toEqual(groups);
});

test("9CFN: a group on chain B alone says so, and the views switch to chain B", () => {
  const rows = [row("G52 – C16", ["A 52", "A 16"], "A"),
    row("A13 – C16", ["B 13", "B 16"], "B"), row("A13 – G52", ["B 13", "B 52"], "B"), row("G52 – C16", ["B 52", "B 16"], "B")];
  const [g] = baseGroups(rows, true);
  expect(g.chains).toEqual(["B"]);
  const members = groupMembers({ by: "multi", key: g.key }, rows, []);
  expect(groupLine({ by: "multi", key: g.key }, members, [], true).title).toBe("Group of 3 bases, 3 pairs, in chain B");
  expect(litOf(members).chain).toBe("B");
  expect(litOf({ rows, bases: [] }).chain, "two chains: no switch").toBe(null);
});

test("8C3A: with chain names shown, the second chain's group can be picked", () => {
  const rows = ["A", "B"].flatMap((c) => [
    row("A13 – C16", [`${c} 13`, `${c} 16`], c), row("A13 – G52", [`${c} 13`, `${c} 52`], c),
  ]);
  const groups = baseGroups(rows, false);
  expect(groups).toHaveLength(2);
  const members = groupMembers({ by: "multi", key: groups[1].key }, rows, [], false);
  expect(members.group?.key).toBe("B 13");
  expect(groupLine({ by: "multi", key: groups[1].key }, members, [], false).items).toHaveLength(2);
});
