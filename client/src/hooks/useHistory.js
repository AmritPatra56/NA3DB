import { useSyncExternalStore } from "react";
import { readHistory, saveHistory, clearHistory, recordStep, leaveStep, emptyHistory, HISTORY_KEY } from "../history.js";

// One copy for the whole page; other tabs share it through the storage event.
let cache = null;
const listeners = new Set();
const snapshot = () => (cache ??= readHistory());
const notify = () => listeners.forEach((f) => f());

function subscribe(f) {
  const fromOtherTab = (e) => {
    if (e.key !== HISTORY_KEY && e.key !== null) return;
    cache = null;
    notify();
  };
  listeners.add(f);
  window.addEventListener("storage", fromOtherTab);
  return () => {
    listeners.delete(f);
    window.removeEventListener("storage", fromOtherTab);
  };
}

export function recordSearch(step, fresh) {
  const next = recordStep(snapshot(), step, fresh);
  if (next === cache) return;
  cache = next;
  saveHistory(next);
  notify();
}

export function leaveSearch() {
  const next = leaveStep(snapshot());
  if (next === cache) return;
  cache = next;
  saveHistory(next);
  notify();
}

export function forgetSearches() {
  clearHistory();
  cache = emptyHistory;
  notify();
}

export const useHistory = () => useSyncExternalStore(subscribe, snapshot);

// Whether the history drawer is open, shared by the rail and the drawer.
let open = false;
const openListeners = new Set();
export function setHistoryOpen(value) {
  open = value;
  openListeners.forEach((f) => f());
}
const subscribeOpen = (f) => {
  openListeners.add(f);
  return () => openListeners.delete(f);
};
export const useHistoryOpen = () => useSyncExternalStore(subscribeOpen, () => open);
