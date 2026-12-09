import { test, expect } from "vitest";
import { copyOf, copyWords, copyTitle } from "../src/symmetryCopy.js";

test("one copy gets the words the user approved", () => {
  expect(copyWords([{ name: "B", symmetry: false }, { name: "B′", symmetry: true }, { name: "D", symmetry: false }]))
    .toBe("B′ is a second copy of chain B. The file stores only one copy; the crystal's symmetry places the other one beside it to make the working molecule.");
});

test("several copies name each one", () => {
  expect(copyWords([{ name: "B′", symmetry: true }, { name: "D′", symmetry: true }]))
    .toBe("B′ is a second copy of chain B. D′ is a second copy of chain D. The file stores only one copy of each chain; the crystal's symmetry places the others beside them to make the working molecule.");
});

test("third copies and long names", () => {
  expect(copyOf("A″")).toEqual({ name: "A″", chain: "A", which: "third" });
  expect(copyOf("A (copy 3_555)")).toEqual({ name: "A (copy 3_555)", chain: "A", which: "another" });
  expect(copyTitle("A (copy 3_555)")).toMatch(/^A \(copy 3_555\) is another copy of chain A\./);
  expect(copyOf("A")).toBeNull();
});

test("no copies, no line", () => {
  expect(copyWords([{ name: "A", symmetry: false }])).toBeNull();
});
