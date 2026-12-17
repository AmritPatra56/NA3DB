// Only this file touches the address and history.
import { isRouted } from "./route.js";

let router = null;
export function attachRouter(made) {
  router = made;
}

export function here() {
  const { pathname, search, hash } = router.state.location;
  return { path: pathname, search, hash };
}

// Each history entry has its own key, so a place in the list can be kept per entry.
export const entryKey = () => router.state.location.key;

function full(url) {
  if (url.startsWith("#")) return here().path + here().search + url;
  if (url.startsWith("?")) return here().path + url;
  return url;
}

export function go(href) {
  const url = new URL(href, window.location.href);
  if (url.origin !== window.location.origin || !isRouted(url.pathname)) {
    window.location.href = href;
    return;
  }
  router.navigate(url.pathname + url.search + url.hash);
}

export function pushAddress(url) {
  if (url === here().path + here().search) return false;
  router.navigate(full(url), { preventScrollReset: true });
  return true;
}

// Tidies the address in place: no new history entry, so Back still leaves, and nothing at all when it is already tidy.
export function tidyAddress(url) {
  if (url === here().path + here().search) return false;
  replaceAddress(url);
  return true;
}

// Keeps the entry's state: an open panel (pushMark) must survive the rewrite.
export function replaceAddress(url) {
  router.navigate(full(url), { replace: true, state: router.state.location.state, preventScrollReset: true });
}

// A move made from outside the page (a step in the search history): the page follows it as it follows Back.
let jumping = false;
export async function jump(url) {
  jumping = true;
  try {
    await router.navigate(url);
  } finally {
    jumping = false;
  }
}

export function onHistory(onMove) {
  const path = here().path;
  let seen = router.state.location.key;
  return router.subscribe((state) => {
    if (state.location.key === seen) return;
    seen = state.location.key;
    const jumped = jumping;
    jumping = false;
    if ((state.historyAction === "POP" || jumped) && state.location.pathname === path) onMove();
  });
}

// A panel gets its own history entry, so Back closes it.
export async function pushMark(mark) {
  const { path, search, hash } = here();
  const url = path + search + hash;
  if (router.state.location.state) await router.navigate(url, { replace: true, state: null, preventScrollReset: true });
  router.navigate(url, { state: mark, preventScrollReset: true });
}

// Swaps the mark of this history entry, so leaving a view adds no step to Back.
export function replaceMark(mark) {
  const { path, search, hash } = here();
  return router.navigate(path + search + hash, { replace: true, state: mark, preventScrollReset: true });
}

export function back() {
  router.navigate(-1);
}

// Steps back out of an open panel, then jumps to a section as a plain link would.
export async function backTo(id) {
  await router.navigate(-1);
  setTimeout(() => { window.location.hash = id; }, 0);
}
