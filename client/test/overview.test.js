import { test, expect } from "vitest";
import { overviewColumns } from "../src/overview.js";

const row = (key) => ({ key, label: key, value: "v" });
const keys = (list) => list.map((r) => r.key);
const CONTENTS = ["polymer_type", "chain_count", "residue_count", "nucleotide_count", "atom_count"];

test("X-ray: experiment left, contents right, Authors beside Published at the bottom", () => {
  const got = overviewColumns(["title", "method", "deposition_date", "resolution", "r_work", "r_free",
                               "all_authors", "published", ...CONTENTS].map(row));
  expect(got.title.key).toBe("title");
  expect(keys(got.left)).toEqual(["method", "resolution", "r_work", "r_free", "deposition_date"]);
  expect(keys(got.right)).toEqual(CONTENTS);
  expect(keys(got.pair)).toEqual(["all_authors", "published"]);
  expect(got.wide).toBeNull();
});

test("NMR: Published fills the last right spot and Authors takes the full width", () => {
  const got = overviewColumns(["title", "method", "deposition_date", "all_authors", "published", ...CONTENTS].map(row));
  expect(keys(got.left)).toEqual(["method", "deposition_date", "polymer_type", "chain_count"]);
  expect(keys(got.right)).toEqual(["residue_count", "nucleotide_count", "atom_count", "published"]);
  expect(got.pair).toEqual([]);
  expect(got.wide.key).toBe("all_authors");
});

test("EM: an even split with Authors beside Published", () => {
  const got = overviewColumns(["method", "resolution", "deposition_date", "all_authors", "published", ...CONTENTS].map(row));
  expect(got.left.length).toBe(got.right.length);
  expect(keys(got.pair)).toEqual(["all_authors", "published"]);
});

test("no gaps whatever is missing, and an unnamed row still shows", () => {
  for (const names of [["method", "published"], ["method", "all_authors"], ["method", "chain_count", "published"], ["something_new"]]) {
    const got = overviewColumns(names.map(row));
    expect(got.left.length).toBe(got.right.length);
    expect(got.left.length * 2 + got.pair.length + (got.wide ? 1 : 0)).toBe(names.length);
  }
  expect(keys(overviewColumns([row("method"), row("something_new")]).right)).toEqual(["something_new"]);
});
