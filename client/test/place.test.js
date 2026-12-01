import { describe, it, expect } from "vitest";
import { keepPlace, placeOf } from "../src/place.js";

describe("place", () => {
  it("gives back the place kept for an entry", () => {
    keepPlace("a", { list: 1500, page: 55 });
    expect(placeOf("a")).toEqual({ list: 1500, page: 55 });
    expect(placeOf("nope")).toBeUndefined();
  });

  it("a newer place for the same entry wins", () => {
    keepPlace("b", { list: 10, page: 0 });
    keepPlace("b", { list: 20, page: 0 });
    expect(placeOf("b").list).toBe(20);
  });

  it("keeps only the last 50 entries", () => {
    for (let i = 0; i < 60; i++) keepPlace(`k${i}`, { list: i, page: 0 });
    expect(placeOf("k0")).toBeUndefined();
    expect(placeOf("k59").list).toBe(59);
    expect(placeOf("k10").list).toBe(10);
  });
});
