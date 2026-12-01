// @vitest-environment jsdom
import { test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import ViewLink from "../src/components/ViewLink.jsx";
import LinkedBar from "../src/components/LinkedBar.jsx";

afterEach(cleanup);

test("the Linked view button shows its state and flips on a click", () => {
  const onLink = vi.fn();
  render(<ViewLink linked={false} onLink={onLink} />);
  const b = screen.getByRole("button", { name: "Linked view" });
  expect(b.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(b);
  expect(onLink).toHaveBeenCalledTimes(1);
  cleanup();
  render(<ViewLink linked onLink={onLink} />);
  expect(screen.getByRole("button", { name: "Close linked view" }).getAttribute("aria-pressed")).toBe("true");
});

test("the workspace bar offers full screen, and no button out of it: Back does that", () => {
  const onFull = vi.fn();
  const { rerender } = render(<LinkedBar full={false} onFull={onFull} />);
  fireEvent.click(screen.getByRole("button", { name: "Full screen" }));
  expect(onFull).toHaveBeenCalledTimes(1);
  rerender(<LinkedBar full onFull={onFull} />);
  expect(screen.queryByRole("button")).toBeNull();
});
