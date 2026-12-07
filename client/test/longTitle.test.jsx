// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import LongTitle from "../src/components/LongTitle.jsx";

class Watch { observe() {} disconnect() {} }

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const tall = (h) => {
  window.ResizeObserver = Watch;
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(h);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(40);
};

test("a title that fits has no more button", () => {
  tall(40);
  render(<LongTitle text="Short title" />);
  expect(screen.getByText("Short title")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
});

test("a cut title opens with more and closes with less", () => {
  tall(120);
  render(<LongTitle text="A very long title" />);
  const b = screen.getByRole("button", { name: "more" });
  fireEvent.click(b);
  expect(b.textContent).toBe("less");
  expect(b.getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(b);
  expect(b.textContent).toBe("more");
});
