import { describe, it, expect } from "vitest";
import { wordsOf } from "../src/words.js";

describe("search words (19.21)", () => {
  it("splits words and keeps a quoted phrase whole", () => {
    expect(wordsOf('trna "group II" intron')).toEqual(["trna", '"group II"', "intron"]);
    expect(wordsOf("")).toEqual([]);
  });
});
