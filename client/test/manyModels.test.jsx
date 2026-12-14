// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { screen, cleanup, configure } from "@testing-library/react";
import { renderAt } from "./render.jsx";
import replies from "./replies.json" with { type: "json" };

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 15000 });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const PATH = "/api/entries/4OPJ/pairs?assembly=";
const model = (n, pairs, unpaired) => ({ model: n, score: 3, pairs, preferred: pairs, of_concern: 0, not_applicable: 0, unpaired });

// 20.7: 1ANR said "8 pairs · 255 unpaired", model 1's pairs beside all 20 models' unpaired, and 560 NtC steps for 28.
// An NMR ensemble is one molecule in many shapes: the counts beside the pictures are the shown model's.
function manyModels() {
  const reply = structuredClone(replies[PATH]);
  reply.napasco = { score: 2.86, pairs: 168, preferred: 168, of_concern: 0, not_applicable: 0, unpaired: 255, unpaired_at: [],
                    models: [model(1, 8, 15), model(2, 11, 9), model(3, 6, 20)],
                    shown: { model: 1, pairs: 8, unpaired: 15 }, range: { min: 6, max: 11 } };
  reply.ntc = { ...reply.ntc, model: 1, models: 3 };
  renderAt("/structure/4OPJ", [], { [PATH]: reply });
}

test("many models: the pairs line counts the shown model and gives the range across models", async () => {
  manyModels();
  const line = (await screen.findByText(/unpaired/, { selector: ".bp_line" })).textContent;
  expect(line).toContain("15 unpaired in model 1 of 3");
  expect(line).toContain("6 to 11 pairs across the 3 models");
  expect(line).not.toContain("255");
  expect(document.querySelector("#bp-napasco + .napasco_block").textContent).toContain("for all 3 models together");
});

test("many models: Conformation counts the steps of the model the map draws, the confal score is all models'", async () => {
  manyModels();
  const box = (await screen.findByText(/NtC steps/)).closest(".bp_box");
  expect(box.textContent).toContain("22 NtC steps in model 1 of 3");
  expect(box.querySelector(".napasco_score")?.textContent ?? "").toMatch(/all 3 models/);
});
