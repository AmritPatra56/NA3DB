// @vitest-environment jsdom
import { test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import ViewsTools from "../src/components/ViewsTools.jsx";

afterEach(cleanup);

const tools = (over = {}) => (
  <ViewsTools switcher={<span>Colour pairs by</span>} full={false} linked={false} onLink={vi.fn()} wide={false} onWide={vi.fn()} {...over} />
);

test("one row under the Views bar holds Colour pairs, Linked view, Enlarge views and the drag hint (19.15)", () => {
  const { container } = render(tools());
  const row = container.querySelector(".views_tools");
  expect(row).not.toBeNull();
  expect(row.textContent).toContain("Colour pairs by");
  expect(screen.getByRole("button", { name: "Linked view" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Enlarge views" })).toBeTruthy();
  expect(row.querySelector(".views_drag").textContent).toBe("or Drag the edge to resize");
});

test("Enlarge views and the drag hint sit together, joined by \"or\": two ways to widen the views", () => {
  const { container } = render(tools());
  const enlarge = screen.getByRole("button", { name: "Enlarge views" });
  expect(enlarge.nextElementSibling).toBe(container.querySelector(".views_drag"));
  expect(container.querySelector(".views_drag .views_or").textContent).toBe("or");
});

test("Enlarge views flips to Shrink views and calls back", () => {
  const onWide = vi.fn();
  render(tools({ wide: true, onWide }));
  fireEvent.click(screen.getByRole("button", { name: "Shrink views" }));
  expect(onWide).toHaveBeenCalledTimes(1);
});

test("in the linked view there is no Enlarge and no edge to drag; in full screen no Linked button either", () => {
  const { container, rerender } = render(tools({ linked: true }));
  expect(screen.queryByRole("button", { name: /views/ })).toBeNull();
  expect(container.querySelector(".views_drag")).toBeNull();
  rerender(tools({ linked: true, full: true }));
  expect(screen.queryByRole("button", { name: /linked view/i })).toBeNull();
});
