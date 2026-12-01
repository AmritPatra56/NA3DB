// @vitest-environment jsdom
import { test, expect, vi, afterEach } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import { renderAt } from "./render.jsx";

vi.mock("../src/components/Landing.jsx", () => ({ default: () => { throw new Error("boom"); } }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("a page that throws shows our own page, keeps the sidebar and tells the server once", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { asked } = renderAt("/");
  expect(await screen.findByRole("heading", { name: "Something went wrong" })).toBeTruthy();
  expect(screen.queryByText(/at Object|boom\n/)).toBeNull();
  expect(screen.getByRole("link", { name: "Back to Full search" })).toBeTruthy();
  expect(document.querySelector(".interface nav, .interface .rail")).toBeTruthy();
  expect(asked.filter((u) => u === "/api/client_error")).toHaveLength(1);
});

test("a broken escape in the address opens the page instead of breaking it", async () => {
  renderAt("/structure/4OPJ#%");
  expect(screen.queryByRole("heading", { name: "Something went wrong" })).toBeNull();
});
