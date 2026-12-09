import { test, expect } from "vitest";
import { overviewColumns } from "../src/overview.js";

const row = (key) => ({ key, label: key, value: "v" });
const keys = (list) => list.map((r) => r.key);

test("the title stands alone and the rest split into the two columns", () => {
  const rows = ["title", "method", "deposition_date", "resolution", "r_work", "r_free", "all_authors", "published",
                "polymer_type", "chain_count", "residue_count", "nucleotide_count", "atom_count"].map(row);
  const got = overviewColumns(rows);
  expect(got.title.key).toBe("title");
  expect(keys(got.left)).toEqual(["method", "resolution", "r_work", "r_free", "deposition_date", "published"]);
  expect(keys(got.right)).toEqual(["polymer_type", "chain_count", "residue_count", "nucleotide_count", "atom_count", "all_authors"]);
});

test("an NMR entry has a shorter left column, with no gaps", () => {
  const got = overviewColumns(["title", "method", "deposition_date", "published", "polymer_type"].map(row));
  expect(keys(got.left)).toEqual(["method", "deposition_date", "published"]);
});

test("a row the lists do not name still shows, at the end of the right column", () => {
  expect(keys(overviewColumns([row("polymer_type"), row("something_new")]).right)).toEqual(["polymer_type", "something_new"]);
});
