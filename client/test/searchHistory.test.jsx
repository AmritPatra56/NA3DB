// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { screen, cleanup, waitFor, configure, fireEvent } from "@testing-library/react";
import { renderAt } from "./render.jsx";
import { HISTORY_KEY } from "../src/history.js";

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 15000 });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

const kept = () => localStorage.getItem(HISTORY_KEY);

test("a finished search is kept once, and typing in the box does not keep another (19.23)", async () => {
  renderAt("/search?entry_id=1TTT");
  await waitFor(() => expect(kept()).toContain("1TTT"));
  const first = kept();
  expect(first).toContain('"count":1');
  fireEvent.change(await screen.findByLabelText("Search within these results"), { target: { value: "magnesium" } });
  await screen.findByDisplayValue("magnesium");
  expect(kept()).toBe(first);
});
