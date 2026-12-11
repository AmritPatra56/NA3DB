import { filtersToParams } from "./searchQuery.js";
import { chipsOf } from "./chips.js";
import { recall, remember, forget } from "./remember.js";

// Search history (19.23): each new search is a step Q1, Q2...; page, sort and view are not.
export const HISTORY_KEY = "na3db.history";
export const MAX_STEPS = 30;
export const emptyHistory = { steps: [], current: null, next: 1 };

export function stepKey(filters, match) {
  const params = filtersToParams(filters);
  if (params.size === 0) return "";
  params.sort();
  return params.toString() + "|" + match;
}

export function stepLabel(filters, registry) {
  const text = (filters.q ?? "").trim();
  return [text && `“${text}”`, ...chipsOf(filters, registry).map((c) => c.text)].filter(Boolean).join(" · ");
}

export const currentStep = (h) => h.steps.find((s) => s.n === h.current) ?? null;

export function recordStep(h, { key, label, count, address }) {
  if (!key) return h;
  const known = h.steps.find((s) => s.key === key);
  if (known) {
    return { ...h, current: known.n, steps: h.steps.map((s) => (s === known ? { ...s, address, count: count ?? s.count } : s)) };
  }
  const last = h.steps.at(-1);
  const from = h.current !== null && last && h.current !== last.n ? h.current : null;
  const steps = [...h.steps, { n: h.next, key, label, count, address, from }].slice(-MAX_STEPS);
  return { steps, current: h.next, next: h.next + 1 };
}

export function fromLabel(h, step) {
  return step.from && h.steps.some((s) => s.n === step.from) ? `from Q${step.from}` : null;
}

export function parseHistory(text) {
  try {
    const h = JSON.parse(text);
    return Array.isArray(h?.steps) && Number.isInteger(h.next) ? h : emptyHistory;
  } catch {
    return emptyHistory;
  }
}

export const readHistory = () => parseHistory(recall(HISTORY_KEY));
export const saveHistory = (h) => remember(HISTORY_KEY, JSON.stringify(h));
export const clearHistory = () => forget(HISTORY_KEY);
