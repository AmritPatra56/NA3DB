// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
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

test("a tap keeps the nucleotide for the page, and the page's pick shows here (13.2)", async () => {
  window.IntersectionObserver = Watch;
  window.ResizeObserver = Watch;
  vi.stubGlobal("fetch", async (url) => new Response(JSON.stringify(replies[url]), { status: replies[url] ? 200 : 404 }));
  const onSet = vi.fn();
  const onShowInViews = vi.fn();
  const { rerender } = render(<SeqMap pdbId="4OPJ" kept={{ key: null, from: null, n: 0, onSet }} onShowInViews={onShowInViews} />);
  await screen.findByRole("button", { name: "Zoom in" });
  fireEvent.click(document.querySelector(".seqmap_svg"), { clientX: 14 * 2 + 1 });
  expect(onSet).toHaveBeenLastCalledWith("A:2 3", "map");
  expect(screen.queryByText("Show in Views")).toBeNull();

  rerender(<SeqMap pdbId="4OPJ" kept={{ key: "B 2", from: "table", n: 1, onSet }} onShowInViews={onShowInViews} />);
  expect(document.querySelector(".seqmap_res").textContent).toMatch(/2$/);
  fireEvent.click(screen.getByText("Show in Views"));
  expect(onShowInViews).toHaveBeenCalledTimes(1);

  fireEvent.click(document.querySelector(".seqmap_svg"), { clientX: 14 * 12 + 1 });
  expect(onSet).toHaveBeenLastCalledWith(null, "map");
});
