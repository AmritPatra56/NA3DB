// @vitest-environment jsdom
import { test, expect, vi, afterEach } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import { renderAt } from "./render.jsx";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("the report page says what failed instead of staying blank", async () => {
  renderAt("/report?entry_id=1TTT", ["/api/fields"]);
  expect(await screen.findByText("Something went wrong on the server")).toBeTruthy();
  expect([...document.querySelectorAll("h1")].map((h) => h.textContent)).toEqual(["Something went wrong"]);
});
