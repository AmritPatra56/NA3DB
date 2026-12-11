// @vitest-environment jsdom
import { test, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import Napasco from "../src/components/Napasco.jsx";

afterEach(cleanup);

const napasco = { score: 85.3, pairs: 10, preferred: 8, of_concern: 1, not_applicable: 1,
                  models: [{ model: 1, score: 85.3, pairs: 10, preferred: 8, of_concern: 1, not_applicable: 1 },
                           { model: 2, score: 80.1, pairs: 10, preferred: 7, of_concern: 2, not_applicable: 1 }] };

test("the entry's score is NAPASCO_G; the heading about pairs stays NAPASCO (19.11)", () => {
  const { container } = render(<Napasco napasco={napasco} shownModel={1} rows={[]} oneChain onFindRow={() => {}} pickProps={{ onPick: () => {} }} />);
  expect(container.querySelector(".napasco_score span").textContent).toBe("NAPASCO_G");
  expect(container.querySelector(".napasco_table th:nth-child(2)").textContent).toBe("NAPASCO_G");
  expect(container.querySelector("#bp-napasco").textContent).toBe("2. How good are they (NAPASCO)");
});
