// @vitest-environment jsdom
import { test, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import Conformation from "../src/components/Conformation.jsx";

afterEach(cleanup);

const key = (container, n = 0) => [...container.querySelectorAll(".pair_legend")[n].children].map((c) => c.textContent);

test("Conformation: the no-class count is in the key and in the note, not also in the line above the bar (26.8)", () => {
  const one = (cana, ntc, n) => ({ cana, name: cana, n, ntcs: [{ ntc, n, background: "#fff" }] });
  const ntc = { models: 1, model: 1, key: [], families: [{ name: "A-form family", n: 47, classes: [one("AAA", "AA00", 47)] },
                                                       { name: "Not assigned", n: 21, classes: [one("NAN", "NANT", 21)] }] };
  const { container } = render(<Conformation rows={[{ key: "confal_score", value: "50.4" }, { key: "confal_percentile", value: "59" }]} ntc={ntc} />);
  expect(container.querySelector(".bp_line").textContent).toBe("Confal percentile 59 · 68 NtC steps");
  expect(container.querySelector(".pair_bar").textContent).toBe("A-formno NtC class");
  expect(key(container)).toEqual(["A-form 47", "no NtC class 21"]);
  expect(container.querySelector(".bp_note").textContent).toBe("21 steps have no NtC class (NANT).");
});
