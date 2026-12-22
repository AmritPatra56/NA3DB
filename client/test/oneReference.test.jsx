// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { screen, cleanup, configure } from "@testing-library/react";
import { renderAt } from "./render.jsx";

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 15000 });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("Save reference is in Citation only; Published links to it (26.8)", async () => {
  renderAt("/structure/4OPJ");
  const save = await screen.findAllByText("Save reference", { selector: "summary" });
  expect(save).toHaveLength(1);
  expect(save[0].closest(".page_section").id).toBe("citations");
  expect(document.querySelector(".published_value a").getAttribute("href")).toBe("#citations");
});
