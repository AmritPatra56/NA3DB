// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import MoleculeRow from "../src/components/MoleculeRow.jsx";

afterEach(cleanup);

const row = {
  entity_id: "1", name: "tRNA", chains: [{ name: "B" }], modelled: "74 / 75", links: [],
  missing: "U901, + 4 more gaps",
  missing_at: [{ chain: null, runs: [{ text: "U901", at: "A 1" }], more: 4 }],
};

test("a missing nucleotide in Molecules is a link that picks it (13.3)", () => {
  const onPick = vi.fn();
  render(<table><tbody><MoleculeRow pdbId="1EUY" row={row} onPickMissing={onPick} /></tbody></table>);
  expect(document.querySelector(".molecule_sub").textContent).toBe("missing U901, + 4 more gaps");
  fireEvent.click(screen.getByRole("button", { name: "U901" }));
  expect(onPick).toHaveBeenCalledWith("A 1");
});

test("without a pick to give, the text stays plain", () => {
  render(<table><tbody><MoleculeRow pdbId="1EUY" row={{ ...row, missing_at: null }} /></tbody></table>);
  expect(screen.queryByRole("button")).toBeNull();
  expect(document.querySelector(".molecule_sub").textContent).toBe("missing U901, + 4 more gaps");
});
