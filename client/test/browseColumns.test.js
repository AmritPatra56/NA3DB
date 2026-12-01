import { test, expect } from "vitest";
import { browseColumns } from "../src/browseColumns.js";

const cards = ["made", "from", "method", "modified", "bound"].map((area) => ({ area }));
const areas = (columns) => columns.map((col) => col.map((c) => c.area));

test("three columns: 3+2 | 5 | 3+2", () => {
  expect(areas(browseColumns(cards, 3))).toEqual([["made", "modified"], ["from"], ["method", "bound"]]);
});

test("two columns: 3+5 | 3+2+2", () => {
  expect(areas(browseColumns(cards, 2))).toEqual([["made", "from"], ["method", "modified", "bound"]]);
});

test("one column keeps the order the server gives", () => {
  expect(areas(browseColumns(cards, 1))).toEqual([["made", "from", "method", "modified", "bound"]]);
});

test("a new card is not lost, a missing one leaves no gap", () => {
  const more = [...cards.filter((c) => c.area !== "modified"), { area: "new" }];
  expect(areas(browseColumns(more, 3))).toEqual([["made"], ["from"], ["method", "bound", "new"]]);
  expect(browseColumns([], 3)).toEqual([[], [], []]);
});
