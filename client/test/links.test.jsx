// @vitest-environment jsdom
import { test, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import Links from "../src/components/Links.jsx";

afterEach(cleanup);

test("links and downloads stay on NA3DB: no rcsb.org link (MG4)", () => {
  const { container } = render(<Links pdbId="1TTT" fasta={3} pairs />);
  const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
  expect(hrefs).toEqual(["/structure/1TTT/fasta", "/api/entries/1TTT/base_pairs?format=csv", "/api/entries/1TTT", "/download/1TTT.zip"]);
});

test("four blue buttons, two on a row, no Report link (19.10, 24.13)", () => {
  const { container } = render(<Links pdbId="1TTT" fasta={3} pairs />);
  const links = [...container.querySelectorAll("a")];
  expect(links).toHaveLength(4);
  expect(links.every((a) => a.classList.contains("download") && !a.classList.contains("download_quiet"))).toBe(true);
  expect(container.textContent).not.toMatch(/Report/);
});
