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

// 5D4D (20.9): a pair with a free nucleotide says why the pictures leave it out.
test("a free nucleotide's pair carries the note under the chain pairings", async () => {
  const path = "/api/entries/4OPJ/pairs?assembly=";
  const reply = structuredClone(replies[path]);
  reply.base_pairs.free_note = "A free nucleotide is not part of any chain.";
  renderAt("/structure/4OPJ", [], { [path]: reply });
  expect(await screen.findByText("A free nucleotide is not part of any chain.")).toBeTruthy();
});
