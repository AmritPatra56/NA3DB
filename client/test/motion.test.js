import { describe, it, expect } from "vitest";
import { scrollBehavior } from "../src/motion.js";

const media = (reduce) => (q) => ({ matches: reduce && q === "(prefers-reduced-motion: reduce)" });

describe("scrollBehavior", () => {
  it("is smooth normally", () => expect(scrollBehavior(media(false))).toBe("smooth"));
  it("is instant when Reduce motion is on", () => expect(scrollBehavior(media(true))).toBe("auto"));
  it("is smooth where matchMedia is missing", () => expect(scrollBehavior(null)).toBe("smooth"));
});
