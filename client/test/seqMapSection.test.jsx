// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import SeqMap from "../src/components/SeqMap.jsx";
import replies from "./replies.json" with { type: "json" };

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

class Watch {
  constructor(cb) { this.cb = cb; }
  observe(target) { this.cb([{ isIntersecting: true, target, contentRect: { width: 1000, height: 600 } }], this); }
  unobserve() {}
  disconnect() {}
}

test("the section holds the zoom and no Expand; Full screen is in the band (10.18)", async () => {
  window.IntersectionObserver = Watch;
  window.ResizeObserver = Watch;
  vi.stubGlobal("fetch", async (url) => new Response(JSON.stringify(replies[url]), { status: replies[url] ? 200 : 404 }));
  render(<SeqMap pdbId="4OPJ" />);
  await screen.findByRole("button", { name: "Zoom in" });
  expect([...document.querySelectorAll("[data-zoom]")].map((b) => b.textContent)).toEqual(["－", "＋", "Fit", "Letters"]);
  expect(screen.queryByText(/Expand/)).toBeNull();
  expect(screen.getByText("Download notation")).toBeTruthy();
  expect(screen.queryByText(/Full screen/)).toBeNull();
});
