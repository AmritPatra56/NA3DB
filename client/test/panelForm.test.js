import { test, expect } from "vitest";
import { registry } from "./registry.js";
import { panelFromParams, withValue, withPill, withPills, filtersOfPanel, fieldsOf, pillsOf, setIn } from "../src/panelForm.js";

const from = (search) => panelFromParams(new URLSearchParams(search), registry);
const method = registry.filters.find((f) => f.key === "experimental_method");

test("a link sets each box, a range only if it is a number", () => {
  const p = from("q=tRNA&author_name=Smith&confal_min=abc&confal_max=80");
  expect(p.values.q).toBe("tRNA");
  expect(p.values.author_name).toBe("Smith");
  expect(p.values.confal_min).toBe("");
  expect(p.values.confal_max).toBe("80");
});

test("a pill group takes the link's values it offers, Any when it names none", () => {
  const p = from("polymer_type=RNA,NOPE,DNA&has_water=With water");
  expect(p.values.polymer_type).toEqual(["DNA", "RNA"]);
  expect(p.values.experimental_method).toEqual(["any"]);
  expect(p.values.has_water).toEqual(["With water"]);
  expect(from("").values.has_water).toEqual([]);
});

test("X-ray and EM each show their own resolution range, never the shared one (10.14)", () => {
  const shown = (q) => ["xray_resolution_min", "em_resolution_min", "resolution_min"].filter((k) => from(q).shown[k]);
  expect(shown("experimental_method=X-RAY DIFFRACTION")).toEqual(["xray_resolution_min"]);
  expect(shown("experimental_method=ELECTRON MICROSCOPY")).toEqual(["em_resolution_min"]);
  expect(shown("experimental_method=X-RAY DIFFRACTION,ELECTRON MICROSCOPY")).toEqual(["xray_resolution_min", "em_resolution_min"]);
  expect(shown("experimental_method=SOLUTION NMR")).toEqual([]);
});

test("resolution shows only while a method that has one is on, or a link fills it", () => {
  expect(from("").shown.resolution_min).toBe(false);
  expect(from("experimental_method=NEUTRON DIFFRACTION").shown.resolution_min).toBe(true);
  expect(from("experimental_method=SOLUTION NMR").shown.resolution_min).toBe(false);
  const filled = from("resolution_max=2");
  expect(filled.shown.resolution_min).toBe(true);
  expect(filled.values.resolution_max).toBe("2");
});

test("Any clears the rest; another pill clears Any and toggles itself", () => {
  let p = from("");
  p = withPill(p, registry, "polymer_type", "DNA");
  expect(p.values.polymer_type).toEqual(["DNA"]);
  p = withPill(p, registry, "polymer_type", "RNA");
  expect(p.values.polymer_type).toEqual(["DNA", "RNA"]);
  p = withPill(p, registry, "polymer_type", "DNA");
  expect(p.values.polymer_type).toEqual(["RNA"]);
  p = withPill(p, registry, "polymer_type", "any");
  expect(p.values.polymer_type).toEqual(["any"]);
});

test("turning the last method with a resolution off hides it and empties both boxes", () => {
  let p = withPills(from(""), registry, "experimental_method", ["X-RAY DIFFRACTION"]);
  p = withValue(withValue(p, "xray_resolution_min", "1"), "xray_resolution_max", "3");
  expect(p.shown.xray_resolution_min).toBe(true);
  p = withPill(p, registry, "experimental_method", "X-RAY DIFFRACTION");
  expect(p.shown.xray_resolution_min).toBe(false);
  expect([p.values.xray_resolution_min, p.values.xray_resolution_max]).toEqual(["", ""]);
});

test("the filters asked: boxes trimmed, pills without Any, in drawn order", () => {
  const p = withValue(from("polymer_type=RNA,DNA"), "author_name", "  Smith ");
  const f = filtersOfPanel(p, registry);
  expect(f.author_name).toBe("Smith");
  expect(f.polymer_type).toEqual(["DNA", "RNA"]);
  expect(f.experimental_method).toEqual([]);
});

test("a category draws its fields once, a range with its partner beside it", () => {
  const demo = fieldsOf(registry, registry.groups.find((g) => g.name === "Demographics"));
  expect(demo.map((f) => f.key)).toEqual(["entry_id", "author_name", "experimental_method",
                                          "xray_resolution_min", "em_resolution_min", "resolution_min"]);
  expect(demo.slice(3).map((f) => f.partner.key)).toEqual(["xray_resolution_max", "em_resolution_max", "resolution_max"]);
});

test("a pill no entry has is left out unless the link picked it; past first are extra", () => {
  const counts = { experimental_method: { "X-RAY DIFFRACTION": 900, "SOLUTION NMR": 300 } };
  const shown = pillsOf(method, counts, []).options.map((o) => [o.value, o.count, o.extra]);
  expect(shown).toEqual([["X-RAY DIFFRACTION", 900, false], ["SOLUTION NMR", 300, false]]);
  expect(pillsOf(method, counts, ["FIBER DIFFRACTION"]).options.map((o) => o.value)).toContain("FIBER DIFFRACTION");
  const before = pillsOf(method, null, []).options;
  expect(before.every((o) => o.count === null)).toBe(true);
  expect(before.findIndex((o) => o.extra)).toBe(4);
});

test("a group counts its fields that hold a value, a range once", () => {
  const demo = registry.groups.find((g) => g.name === "Demographics");
  expect(setIn(registry, demo, panelFromParams(new URLSearchParams(""), registry))).toBe(0);
  const panel = panelFromParams(new URLSearchParams("entry_id=1A1T&experimental_method=X-RAY+DIFFRACTION&xray_resolution_max=2"), registry);
  expect(setIn(registry, demo, panel)).toBe(3);
});

test("a hidden filter is not drawn in its group, but a link still sets it (19.22)", () => {
  const group = registry.groups.find((g) => g.name === "Structure Components");
  expect(fieldsOf(registry, group).map((f) => f.key)).not.toContain("polymer_type");
  expect(fieldsOf(registry, group).map((f) => f.key)).toContain("entity_name");
  expect(from("polymer_type=RNA").values.polymer_type).toEqual(["RNA"]);
});
