// @vitest-environment jsdom
import { test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import TwoDPairs from "../src/components/TwoDPairs.jsx";

afterEach(cleanup);

const GROUPS = [
  { key: "au", label: "cWW A–U", count: 1200, on: true },
  { key: "gc", label: "cWW G–C", count: 2, on: true },
  { key: "gu", label: "cWW G–U", count: 0, on: true },
  { key: "nc", label: "Others", count: 5, on: false },
];

test("one switch per group, with its count; a group with no pairs cannot be switched", () => {
  render(<TwoDPairs groups={GROUPS} onToggle={() => {}} />);
  expect(screen.getByRole("group", { name: "Base pairs to draw" })).toBeTruthy();
  expect(screen.getByRole("checkbox", { name: /cWW A–U\s*1,200/ }).checked).toBe(true);
  expect(screen.getByRole("checkbox", { name: /Others/ }).checked).toBe(false);
  expect(screen.getByRole("checkbox", { name: /cWW G–U/ }).disabled).toBe(true);
});

test("switching a group tells the owner which one", () => {
  const onToggle = vi.fn();
  render(<TwoDPairs groups={GROUPS} onToggle={onToggle} />);
  fireEvent.click(screen.getByRole("checkbox", { name: /Others/ }));
  expect(onToggle).toHaveBeenCalledWith("nc");
});
