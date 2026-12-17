import { filtersToParams } from "./searchQuery.js";
import { chipsOf } from "./chips.js";
import { resultRows, partOf } from "./resultRows.js";
import { recall, remember, forget } from "./remember.js";
import { wordsOf } from "./words.js";

// Search history as questions (19.23, 19.21): a search started from outside Full search
// opens a question Q1, Q2...; each change made in Full search is a step 1, 2, 3 of it.
export const HISTORY_KEY = "na3db.questions";
export const MAX_STEPS = 30;
// A step older than this is forgotten as current, as PubMed ends its history after 8 hours (19.14).
export const STEP_LIFE_MS = 8 * 60 * 60 * 1000;
export const emptyHistory = { questions: [], current: null, next: 1 };

export function stepKey(filters, match) {
  const params = filtersToParams(filters);
  if (params.size === 0) return "";
  params.sort();
  return params.toString() + "|" + match;
}

const quote = (w) => `“${w.replaceAll('"', "")}”`;

// The pieces of a search in the home rows' words and order (25.8), so a step can say "+ “ribosome”".
export function stepParts(filters, registry) {
  const words = wordsOf(filters.q).map((w) => ({ key: "q", value: w, text: quote(w) }));
  return resultRows([...words, ...chipsOf(filters, registry)]).flatMap((row) => row.chips.map(partOf));
}

export const stepLabel = (filters, registry) => stepParts(filters, registry).join(" · ");

const questionOf = (h, n) => h.questions.find((q) => q.n === n) ?? null;

export function currentStep(h) {
  if (!h.current) return null;
  const question = questionOf(h, h.current.q);
  const step = question?.steps.find((s) => s.s === h.current.s);
  return step ? { question, step } : null;
}

// The current step, while it is under 8 hours old.
export function liveStep(h, now = Date.now()) {
  const here = currentStep(h);
  return here && now - (here.step.at ?? 0) <= STEP_LIFE_MS ? here : null;
}

// Where the magnifier on a structure page goes: back to your search, else plain Full search (19.14).
export const searchHref = (h, now = Date.now()) => liveStep(h, now)?.step.address ?? "/search";

const total = (questions) => questions.reduce((n, q) => n + q.steps.length, 0);

// fresh: the search came from outside Full search (home page, a link, a plain Full search).
export function recordStep(h, { key, parts, count, address, at }, fresh) {
  if (!key) return h.current ? { ...h, current: null } : h;
  for (const q of h.questions) {
    const known = q.steps.find((s) => s.key === key);
    if (known) {
      const steps = q.steps.map((s) => (s === known ? { ...s, address, at, count: count ?? s.count } : s));
      return { ...h, questions: h.questions.map((x) => (x === q ? { ...q, steps } : x)), current: { q: q.n, s: known.s } };
    }
  }
  const here = currentStep(h);
  const opens = fresh || !here;
  let questions;
  let current;
  if (opens) {
    questions = [...h.questions, { n: h.next, steps: [{ s: 1, key, parts, count, address, at, from: null }] }];
    current = { q: h.next, s: 1 };
  } else {
    const { question, step } = here;
    const s = question.steps.length + 1;
    const from = step.s === question.steps.at(-1).s ? null : step.s;
    const grown = { ...question, steps: [...question.steps, { s, key, parts, count, address, at, from }] };
    questions = h.questions.map((q) => (q === question ? grown : q));
    current = { q: question.n, s };
  }
  // The oldest questions go first; the current one stays.
  while (total(questions) > MAX_STEPS && questions.length > 1 && questions[0].n !== current.q) questions = questions.slice(1);
  return { questions, current, next: opens ? h.next + 1 : h.next };
}

// The home page leaves the search: no step is current, and every step stays (19.21).
export const leaveStep = (h) => (h.current ? { ...h, current: null } : h);

export const parentOf = (question, step) =>
  question.steps.find((s) => s.s === (step.from ?? step.s - 1)) ?? null;

// What a step changed: "+ X-ray", "− “trna”"; the first step says the whole search.
export function changeOf(question, step) {
  const parent = parentOf(question, step);
  if (!parent) return step.parts.join(" · ");
  const added = step.parts.filter((p) => !parent.parts.includes(p)).map((p) => "+ " + p);
  const gone = parent.parts.filter((p) => !step.parts.includes(p)).map((p) => "− " + p);
  return [...added, ...gone].join(", ");
}

// The steps that led to this one, first to last.
export function pathOf(question, step) {
  const path = [step];
  for (let at = parentOf(question, step); at && path.length <= question.steps.length; at = parentOf(question, at)) path.unshift(at);
  return path;
}

export const lastAt = (question) => Math.max(...question.steps.map((s) => s.at ?? 0));

export function parseHistory(text) {
  try {
    const h = JSON.parse(text);
    return Array.isArray(h?.questions) && Number.isInteger(h.next) ? h : emptyHistory;
  } catch {
    return emptyHistory;
  }
}

export const readHistory = () => parseHistory(recall(HISTORY_KEY));
export const saveHistory = (h) => remember(HISTORY_KEY, JSON.stringify(h));
export const clearHistory = () => forget(HISTORY_KEY);
