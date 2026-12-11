import { describe, it, expect } from "vitest";
import { wordsOf, chipLabel } from "../src/words.js";

describe("search words (19.21)", () => {
  it("splits words and keeps a quoted phrase whole", () => {
    expect(wordsOf('trna "group II" intron')).toEqual(["trna", '"group II"', "intron"]);
    expect(wordsOf("")).toEqual([]);
  });

  it("a chip under the box says its value, red when it leaves entries out", () => {
    expect(chipLabel({ key: "polymer_type", text: "Polymer type: DNA" })).toEqual({ label: "DNA", out: false });
    expect(chipLabel({ key: "not_source_organism", text: "Organism: not Homo sapiens" })).toEqual({ label: "not Homo sapiens", out: true });
    expect(chipLabel({ key: "resolution", text: "Resolution ≤ 2" })).toEqual({ label: "Resolution ≤ 2", out: false });
    expect(chipLabel({ key: "q", text: "“trna”" })).toEqual({ label: "“trna”", out: false });
  });
});
