import { panelFromParams, filtersOfPanel } from "./panelForm.js";
import { DISPLAY_PARAMS } from "./constants.js";

// Sorts the site no longer offers; old links to them open with the default.
const RETIRED_SORTS = ["best"];

const NOT = "not_";
const VIEWS = ["cards", "lines", "grid"];

export function filtersFromParams(params, registry) {
  const filters = filtersOfPanel(panelFromParams(params, registry), registry);
  for (const key of [...registry.text_filters, ...registry.pill_filters]) {
    const value = params.get(NOT + key);
    if (value) filters[NOT + key] = value;
  }
  return filters;
}

export const filtersOfPath = (path, registry) =>
  filtersFromParams(new URLSearchParams(path.slice(path.indexOf("?") + 1)), registry);

export const askedValues = (search) => [...new URLSearchParams(search).values()].flatMap((v) => v.split(","));

export const excludedOf = (filters) => Object.fromEntries(Object.entries(filters).filter(([k]) => k.startsWith(NOT)));

export function filtersToParams(filters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (Array.isArray(value)) {
      if (value.length > 0) params.set(key, value.join(","));
    } else if (value !== "") {
      params.set(key, value);
    }
  }
  return params;
}

export function perPageFrom(asked, registry) {
  const n = Math.floor(Number(asked));
  if (!Number.isFinite(n) || n < 1) return registry.default_page_size;
  return Math.min(n, registry.max_page_size);
}

const PANEL_CHOICES = { open: true, closed: false };

// What the reader chose for the filter panel, or null when they never touched it.
export const panelChoiceOf = (search) => PANEL_CHOICES[new URLSearchParams(search).get("panel")] ?? null;

const isEmpty = (v) => (Array.isArray(v) ? v.length === 0 : v == null || v === "");

export const isSearch = (filters) => !Object.values(filters).every(isEmpty);

// The same from the address alone, before the list of filters has loaded.
export const isSearchAddress = (search) =>
  [...new URLSearchParams(search)].some(([key, value]) => !DISPLAY_PARAMS.includes(key) && !isEmpty(value));

// Nothing asked (plain Full search): newest first. Anything asked: entry ID.
export const defaultSortOf = (filters, registry) =>
  isSearch(filters) ? registry.default_sort : (registry.browse_sort ?? registry.default_sort);

// A sort the reader never picked follows the filters; one they picked stays.
export function sortAfter(query, change, filters, registry) {
  if ("sort" in change || query.sort !== defaultSortOf(query.filters, registry)) return change.sort ?? query.sort;
  return defaultSortOf(filters, registry);
}

export function queryFromAddress(search, registry) {
  const params = new URLSearchParams(search);
  const page = Number(params.get("page"));
  const match = params.get("match");
  const view = params.get("view") === "arcs" ? "grid" : params.get("view");
  const filters = filtersFromParams(params, registry);
  // Old links: Excludes turned the whole search round; now it leaves out the words (19.21).
  if (match === "excludes" && filters.q) {
    filters.not_q = [filters.not_q, filters.q].filter(Boolean).join(" ");
    filters.q = "";
  }

  return {
    filters,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    sort: registry.sorts.some((s) => s.key === params.get("sort")) ? params.get("sort")
        : params.has("sort") && !RETIRED_SORTS.includes(params.get("sort")) ? "" : defaultSortOf(filters, registry),
    perPage: perPageFrom(params.get("per_page"), registry),
    match: registry.default_match,
    view: VIEWS.includes(view) ? view : "cards",
    panelChoice: panelChoiceOf(search),
  };
}

export function addressOf(query, registry) {
  const params = filtersToParams(query.filters);
  if (query.page > 1) params.set("page", query.page);
  if (query.sort !== defaultSortOf(query.filters, registry)) params.set("sort", query.sort);
  if (query.panelChoice !== null) params.set("panel", query.panelChoice ? "open" : "closed");
  if (query.view !== "cards") params.set("view", query.view);
  if (query.perPage !== registry.default_page_size) params.set("per_page", query.perPage);
  if (query.match !== registry.default_match) params.set("match", query.match);
  const search = params.toString();
  return search === "" ? "" : "?" + search;
}

// A page typed past the end comes back as the last page; the address says so (19.9).
export function pageFixedAddress(query, reply, registry) {
  if (!reply?.page || reply.page === query.page) return null;
  return addressOf({ ...query, page: reply.page }, registry);
}

export function entriesPath(query) {
  const params = filtersToParams(query.filters);
  if (query.page > 1) params.set("page", query.page);
  if (query.sort) params.set("sort", query.sort);
  params.set("per_page", query.perPage);
  params.set("match", query.match);
  return "/api/entries?" + params.toString();
}

export function suggestionHref(query, registry, suggestion) {
  const params = new URLSearchParams(addressOf(query, registry));
  params.set(suggestion.field, suggestion.value);
  params.delete("page");
  return "/search?" + params.toString().replaceAll("+", "%20");
}

export function countPath(query) {
  const params = filtersToParams(query.filters);
  params.set("match", query.match);
  return "/api/count?" + params.toString();
}

export function boxSuggestPath(query, text) {
  const params = filtersToParams(query.filters);
  params.delete("q");
  params.set("match", query.match);
  params.set("q", text);
  return "/api/box_suggestions?" + params.toString();
}
