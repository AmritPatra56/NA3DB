import { describe, it, expect } from "vitest";
import { SHARE, clampShare, shareAt, storedShare, savedText, nudged, shareStyle } from "../src/viewsShare.js";

describe("views share", () => {
  it("never goes below 40% or above 70%", () => {
    expect(clampShare(0.1)).toBe(0.4);
    expect(clampShare(0.9)).toBe(0.7);
    expect(clampShare(0.5)).toBe(0.5);
  });

  it("reads the share from where the edge is dragged", () => {
    // A 2,040 px wide body ending at 2,200: 2,000 px of room after the gap.
    expect(shareAt(1180, 2200, 2040)).toBeCloseTo(0.5);
    expect(shareAt(200, 2200, 2040)).toBe(0.7);
    expect(shareAt(2100, 2200, 2040)).toBe(0.4);
  });

  it("brings back what was kept, and the old Enlarge choice as wide", () => {
    expect(storedShare("0.550", null)).toBe(0.55);
    expect(storedShare("2", null)).toBe(0.7);
    expect(storedShare("auto", "on")).toBeNull();
    expect(storedShare(null, "on")).toBe(SHARE.max);
    expect(storedShare(null, null)).toBeNull();
    expect(storedShare("junk", null)).toBeNull();
  });

  it("keeps a share as short text, and auto as auto", () => {
    expect(savedText(0.5512)).toBe("0.551");
    expect(savedText(null)).toBe("auto");
  });

  it("arrow keys move the edge one step, inside the bounds", () => {
    expect(nudged(0.5, "ArrowLeft")).toBeCloseTo(0.52);
    expect(nudged(0.5, "ArrowRight")).toBeCloseTo(0.48);
    expect(nudged(0.7, "ArrowLeft")).toBe(0.7);
    expect(nudged(0.5, "Enter")).toBeNull();
  });

  it("caps the sections only until the reader picks a width", () => {
    expect(shareStyle(null)).toEqual({ "--share": 0.45, "--cap": "1400px" });
    expect(shareStyle(0.6)["--cap"]).toBe("100000px");
  });
});
