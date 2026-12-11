// @vitest-environment jsdom
import { test, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import Molecules from "../src/components/Molecules.jsx";

afterEach(cleanup);

const group = (kind, title) => ({ kind, title, rows: [] });
const fasta = <button type="button">FASTA</button>;

test("FASTA sits at the end of the Jump to line, with no bar of its own above", () => {
  render(<Molecules sectionId="molecules" pdbId="1B23" groups={[group("rna", "RNA"), group("protein", "Protein")]}
                    summary="1 RNA · 1 protein · 4 ligands" end={fasta} />);
  const line = screen.getByRole("button", { name: "FASTA" }).closest(".molecules_top");
  expect(line.textContent).toContain("Jump to: RNA · Protein");
  expect(document.querySelector(".section_bar")).toBeNull();
});

test("with no Jump to line, FASTA sits at the end of the summary line", () => {
  render(<Molecules sectionId="molecules" pdbId="4OPJ" groups={[group("dna", "DNA")]} summary="2 DNA" end={fasta} />);
  const line = screen.getByRole("button", { name: "FASTA" }).closest(".molecules_top");
  expect(line.textContent).toContain("2 DNA");
  expect(document.querySelector(".jump_to")).toBeNull();
});
