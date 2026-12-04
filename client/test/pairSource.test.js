import { test, expect } from "vitest";
import { pairSourceOf, withSource, searchWith, assemblyLink } from "../src/pairSource.js";

test("NApair unless the address asks for FR3D", () => {
  expect(pairSourceOf("")).toBe("napair");
  expect(pairSourceOf("?pairs=fr3d")).toBe("fr3d");
  expect(pairSourceOf("?assembly=1&pairs=fr3d")).toBe("fr3d");
  expect(pairSourceOf("?pairs=FR3D")).toBe("napair");
  expect(pairSourceOf("?pairs=dssr")).toBe("napair");
});

test("API addresses change only for FR3D", () => {
  expect(withSource("/api/entries/470D/pairs", "napair")).toBe("/api/entries/470D/pairs");
  expect(withSource("/api/entries/470D/pairs", "fr3d")).toBe("/api/entries/470D/pairs?source=fr3d");
  expect(withSource("/api/entries/470D/arcs?assembly=1", "fr3d")).toBe("/api/entries/470D/arcs?assembly=1&source=fr3d");
});

test("the page query keeps the assembly when the source changes, and the other way round", () => {
  expect(searchWith("?assembly=1", { pairs: "fr3d" })).toBe("?assembly=1&pairs=fr3d");
  expect(searchWith("?assembly=1&pairs=fr3d", { pairs: "napair" })).toBe("?assembly=1");
  expect(searchWith("?pairs=fr3d", { assembly: "au" })).toBe("?pairs=fr3d&assembly=au");
  expect(searchWith("?pairs=fr3d", { pairs: "napair" })).toBe("");
});

test("assembly links keep FR3D, and add nothing for NApair", () => {
  expect(assemblyLink("1", "napair")).toBe("?assembly=1#base-pairs");
  expect(assemblyLink("1", "fr3d")).toBe("?assembly=1&pairs=fr3d#base-pairs");
});
