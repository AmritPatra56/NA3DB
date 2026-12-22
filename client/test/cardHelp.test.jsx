// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import ResultCard from "../src/components/ResultCard.jsx";
import { go } from "../src/address.js";
import entry from "./entry1ttt.json" with { type: "json" };

vi.mock("../src/address.js", async (real) => ({ ...await real(), go: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const help = { "confal-score": "About confal.", "napasco-g": "About NAPASCO." };
const scored = { ...entry, card: [...entry.card, { key: "confal_score", value: "43.6" }, { key: "napasco_score", value: "2.86" }] };
const card = (props) => render(<MemoryRouter><ResultCard entry={scored} {...props} /></MemoryRouter>);

test("the two scores on a card have a ?, which opens its note and not the structure (26.7)", () => {
  card({ help });
  const confal = screen.getByLabelText("What Confal score means");
  const napasco = screen.getByLabelText("What NAPASCO_G means");
  expect(document.querySelectorAll(".card_facts .help")).toHaveLength(2);
  fireEvent.click(confal);
  expect(confal.parentElement.open).toBe(true);
  expect(confal.parentElement.textContent).toContain("About confal.");
  fireEvent.click(napasco);
  expect([confal.parentElement.open, napasco.parentElement.open]).toEqual([false, true]);
  expect(go).not.toHaveBeenCalled();
  fireEvent.click(document.querySelector(".card_title"));
  expect(go).toHaveBeenCalledWith("/structure/1TTT");
});

test("without the help texts the labels stand alone", () => {
  card({ help: null });
  expect(screen.getByText("Confal score")).toBeTruthy();
  expect(document.querySelector(".help")).toBeNull();
});
