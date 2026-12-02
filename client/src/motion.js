// "smooth" scrolling, unless the system asks for less motion (10.22).
// The default is wrapped: a bare window.matchMedia called on its own throws "Illegal invocation".
export const scrollBehavior = (matchMedia = (q) => globalThis.matchMedia?.(q)) =>
  matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "auto" : "smooth";
