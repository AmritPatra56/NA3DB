// @vitest-environment jsdom
import { test, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import PairTable from "../src/components/PairTable.jsx";

afterEach(cleanup);

const pair = (n, rating) => ({ chain: "A", pair: `G${n} - C${n + 10}`, ends: [`A.G${n}`, `A.C${n + 10}`],
  family: "cWW", name: "cWW", class: "cWW_G-C", napasco: 50, rating, rmsd: 0.2, nearest: "1EHZ" });

test("every rating gets the same dot and word, and none is boxed (visual identity, section 8)", () => {
  const { container } = render(<PairTable pairs={[pair(1, "preferred"), pair(2, "of_concern"), pair(3, "not_applicable"), pair(4, null)]}
                                          onShowPair={() => {}} />);
  const cells = [...container.querySelectorAll(".rating_cell")];
  expect(cells.map((c) => c.textContent)).toEqual(["preferred", "of concern", "not applicable"]);
  expect(cells.map((c) => c.querySelector("i").className)).toEqual(["rating_preferred", "rating_of_concern", "rating_not_applicable"]);
  expect(container.querySelector(".concern_tag")).toBeNull();
});
