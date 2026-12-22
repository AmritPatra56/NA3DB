// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";
import NtcStepTable from "../src/components/NtcStepTable.jsx";
import { foundAt, stepAt } from "../src/steps.js";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const STEPS = [
  { key: "step|A 1|A 2", chain: "A", step: "G1 – C2", ntc: "AA00", cana: "AAA", confal: 91, rmsd: 0.174, closest: null, ends: ["A 1", "A 2"] },
  { key: "step|A 2|A 3", chain: "A", step: "C2 – G3", ntc: "NANT", cana: "NAN", confal: 0, rmsd: 0.581, closest: "BB10", ends: ["A 2", "A 3"] },
];

test("a nucleotide finds the step it starts, else the one it ends; a chain's copy finds its chain's", () => {
  expect(foundAt(STEPS, "step|A 2|A 3")).toBe(1);
  expect(foundAt(STEPS, stepAt("A 1"))).toBe(0);
  expect(foundAt(STEPS, stepAt("A 3"))).toBe(1);
  expect(foundAt(STEPS, stepAt("A:2 2"))).toBe(1);
  expect(foundAt(STEPS, stepAt("B 1"))).toBe(-1);
});

test("folded until opened, then asks for the steps once and shows a step in the 1D", async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ steps: STEPS }), { status: 200 }));
  vi.stubGlobal("fetch", fetch);
  const shown = vi.fn();
  const { container, findByText } = render(<NtcStepTable pdbId="1EHZ" total={2} rowOn={null} find={null} onShowStep={shown} />);
  expect(container.querySelector("summary").textContent).toBe("Show all 2 steps");
  expect(fetch).not.toHaveBeenCalled();

  const box = container.querySelector("details");
  box.open = true;
  fireEvent(box, new Event("toggle"));
  fireEvent.click(await findByText("C2 – G3"));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toBe("/api/entries/1EHZ/ntc_steps");
  expect(shown).toHaveBeenCalledWith("A 2", "A 3", "step|A 2|A 3", STEPS[1]);
  await waitFor(() => expect(container.querySelectorAll("tbody tr")).toHaveLength(3));
  expect(container.querySelector("tbody tr:last-child").textContent).toBe("AC2 – G3NANTNAN00.581BB10");
});

test("a step with alternate positions: each row is found by its own key, a nucleotide finds alt. A", () => {
  const alts = ["A", "B", "C"].map((a) => ({ ...STEPS[0], key: `step|A 1|A 2|${a}|${a}`, step: `G1 – C2, alt. ${a}` }));
  expect(foundAt(alts, "step|A 1|A 2|B|B")).toBe(1);
  expect(foundAt(alts, "step|A 1|A 2|C|C")).toBe(2);
  expect(foundAt(alts, stepAt("A 1"))).toBe(0);
});

test("the hint sends the reader to the views, not only the 1D (25.3)", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ steps: STEPS }) })));
  const { findByText } = render(<NtcStepTable pdbId="1EHZ" total={2} find={{ row: "step|A 1|A 2" }} onShowStep={() => {}} />);
  expect(await findByText("Select a step to show it in the views.")).toBeTruthy();
});
