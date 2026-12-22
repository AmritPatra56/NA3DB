// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import Views from "../src/components/Views.jsx";

vi.mock("../src/components/OneD.jsx", () => ({ default: () => null }));
vi.mock("../src/components/TwoD.jsx", () => ({ default: () => null }));
vi.mock("../src/components/View3D.jsx", () => ({ default: ({ mounted }) => <p>{mounted ? "3D on" : "3D off"}</p> }));

afterEach(cleanup);

const page = (choice, more) => <Views pdbId="1TTT" viewer choice={choice} kept={{ key: null, onSet: () => {} }} {...more} />;
const choiceOf = (onStart3d, change) => ({ open: "1d", mounted: false, linked: false, onShow: () => {}, onStart3d, ...change });

test("the 3D starts once, when its panel is first shown", () => {
  const start = vi.fn();
  const { rerender } = render(page(choiceOf(start)));
  expect(start).not.toHaveBeenCalled();
  rerender(page(choiceOf(start, { open: "2d" })));
  expect(start).not.toHaveBeenCalled();
  rerender(page(choiceOf(start, { open: "3d" })));
  expect(start).toHaveBeenCalledTimes(1);
  rerender(page(choiceOf(start, { open: "3d", mounted: true })));
  rerender(page(choiceOf(start, { open: "1d", mounted: true })));
  rerender(page(choiceOf(start, { open: "3d", mounted: true })));
  expect(start).toHaveBeenCalledTimes(1);
});

test("linked views show the 1D and 2D and do not start the 3D; unlinking with the 3D open does", () => {
  const start = vi.fn();
  const { container, rerender } = render(page(choiceOf(start, { open: "3d", linked: true })));
  expect([...container.querySelectorAll(".view_panel")].map((p) => p.hidden)).toEqual([false, false, true]);
  expect(start).not.toHaveBeenCalled();
  rerender(page(choiceOf(start, { open: "3d" })));
  expect(start).toHaveBeenCalledTimes(1);
});

test("without the viewer installed nothing starts", () => {
  const start = vi.fn();
  render(page(choiceOf(start, { open: "3d" }), { viewer: false }));
  expect(start).not.toHaveBeenCalled();
});
