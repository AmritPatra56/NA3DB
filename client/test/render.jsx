import { createMemoryRouter, RouterProvider } from "react-router";
import { render } from "@testing-library/react";
import { vi } from "vitest";
import { site } from "../src/routes.jsx";
import { attachRouter } from "../src/address.js";
import { PHONE } from "../src/constants.js";
import replies from "./replies.json" with { type: "json" };
import fields from "./fields.json" with { type: "json" };

const ANSWERS = { ...replies, "/api/fields": fields };

class Watch {
  constructor(cb) { this.cb = cb; }
  observe(target) { this.cb([{ isIntersecting: true, target, contentRect: { width: 1000, height: 600 } }], this); }
  unobserve() {}
  disconnect() {}
}
function noScreen(phone) {
  window.matchMedia = (query) => ({ matches: phone && query === PHONE, media: query, addEventListener() {}, removeEventListener() {} });
  window.IntersectionObserver = Watch;
  window.ResizeObserver = Watch;
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
}

// Paths in `broken` answer 500, as a failing server would. `more`: answers only this test needs.
export function renderAt(path, broken = [], more = {}, phone = false) {
  noScreen(phone);
  const asked = [];
  vi.stubGlobal("fetch", async (url) => {
    asked.push(url);
    if (broken.includes(url)) return new Response(JSON.stringify({ error: "Something went wrong on the server" }), { status: 500 });
    const body = more[url] ?? ANSWERS[url];
    return body === undefined
      ? new Response(JSON.stringify({ error: `Nothing at ${url}` }), { status: 404 })
      : new Response(JSON.stringify(body), { status: 200 });
  });
  const router = createMemoryRouter(site, { initialEntries: [path] });
  attachRouter(router);
  return { ...render(<RouterProvider router={router} />), router, asked };
}
