import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useApi } from "./useApi.js";
import { useCount } from "./useCount.js";
import { usePanelFold } from "./usePanelFold.js";
import { queryFromAddress, sortAfter, entriesPath, countPath, boxSuggestPath, addressOf, pageFixedAddress, suggestionHref, excludedOf, askedValues } from "../searchQuery.js";
import { panelFromParams, filtersOfPanel, withValue, withPill } from "../panelForm.js";
import { chipsOf, withoutChip } from "../chips.js";
import { searchable } from "../query.js";
import { resultsOf, paintedOf, totalOf } from "../searchAnswer.js";
import { here, go, pushAddress, tidyAddress, onHistory } from "../address.js";
import { stepKey, stepParts } from "../history.js";
import { wordsOf } from "../words.js";
import { recordSearch } from "./useHistory.js";
import { settledFilters, notApplied } from "../draftChips.js";

const toAddress = (search) => pushAddress(here().path + search);
const tidyTo = (search) => tidyAddress(here().path + search);

export function useSearch() {
  const fields = useApi("/api/fields");
  const registry = fields.data;
  const counts = useApi("/api/pill_counts");
  const [chosen, setChosen] = useState(null);
  const query = chosen ?? (registry ? queryFromAddress(here().search, registry) : null);
  const fold = usePanelFold(query);
  const [round, setRound] = useState(0);
  const reply = useApi(query ? entriesPath(query) : null, 0, round);
  const [edited, setEdited] = useState(null);
  const panel = edited ?? (registry ? panelFromParams(new URLSearchParams(here().search), registry) : null);
  const [asked] = useState(() => askedValues(here().search));
  // The search box (19.21): empty, to search further; what is searched shows as chips under it.
  const kept = query?.filters.q ?? "";
  const [typed, setTyped] = useState("");
  // The filter field being typed in, whose pick waits for Enter or leaving it (25.8).
  const [typing, setTyping] = useState(null);
  // Whether the next finished search was made here (a step) or came from outside (a new question).
  const madeFrom = useRef(null);

  const filtersOf = (form, excluded = excludedOf(query.filters)) => ({ ...filtersOfPanel(form, registry), ...excluded });
  const counter = useCount((form) => countPath({ filters: filtersOf(form), match: query.match }));

  // A reader's search is a new history entry; tidying an address already in history is not.
  function search(change, form = panel, redraw = false, excluded = undefined, write = toAddress) {
    const filters = filtersOf(form, excluded);
    if (write === toAddress) madeFrom.current = stepKey(query.filters, query.match);
    const next = { ...query, ...change, filters, sort: sortAfter(query, change, filters, registry) };
    write(addressOf(next, registry));
    setEdited(form);
    setChosen(redraw ? { ...next, filters: query.filters } : next);
    if (!redraw) {
      setRound(round + 1);
      counter.drop();
    }
  }
  function edit(form) {
    setEdited(form);
    counter.ask(form);
  }

  useEffect(() => {
    if (registry) tidyTo(addressOf(queryFromAddress(here().search, registry), registry));
  }, [registry]);

  const back = useEffectEvent(() => {
    if (!registry) return;
    const was = queryFromAddress(here().search, registry);
    search({ ...was, panelChoice: query.panelChoice }, panelFromParams(new URLSearchParams(here().search), registry),
           false, excludedOf(was.filters), tidyTo);
  });
  useEffect(() => onHistory(back), []);

  const fixed = query && registry ? pageFixedAddress(query, reply.data, registry) : null;
  useEffect(() => {
    if (fixed !== null) tidyTo(fixed);
  }, [fixed]);

  // A finished search becomes a history step (19.23): only a new answer makes one, not a new query.
  const keepStep = useEffectEvent((answer) => {
    if (!registry || fixed !== null) return;
    const fresh = !madeFrom.current;
    madeFrom.current = null;
    recordSearch({
      key: stepKey(query.filters, query.match),
      parts: stepParts(query.filters, registry),
      count: answer.total,
      address: "/search" + addressOf(query, registry),
      at: Date.now(),
    }, fresh);
  });
  useEffect(() => {
    if (reply.data) keepStep(reply.data);
  }, [reply.data]);

  const error = fields.error ?? reply.error;
  const results = resultsOf(reply, error);
  const total = totalOf(reply, counter.count, searchable(panel?.values.q.trim() ?? ""), counter.cleared);

  function remove(chip) {
    const { form, excluded } = withoutChip(panel, excludedOf(query.filters), registry, chip);
    search({ page: 1 }, form, false, excluded);
  }
  const setWords = (q) => search({ page: 1 }, withValue(panel, "q", q));
  const plus = (more) => [kept.trim(), more.trim()].filter(Boolean).join(" ");
  const chips = registry ? chipsOf(paintedOf(reply, registry), registry) : [];
  // Ticked but not applied yet (25.8): named in one line under the rows.
  const ready = registry && query && panel;
  const waiting = ready ? notApplied(chipsOf(query.filters, registry), chipsOf(settledFilters(filtersOf(panel), query.filters, typing), registry)) : "";
  return {
    registry,
    words: {
      text: typed,
      setText: setTyped,
      clear: () => setTyped(""),
      commit: () => {
        setTyped("");
        if (typed.trim()) setWords(plus(typed));
        else search({ page: 1 });
      },
      pick: (item) => {
        setTyped("");
        if (item.href) go(item.href);
        else if (item.filter) search({ page: 1 }, withValue(panel, item.filter, item.value));
        else setWords(plus(item.value));
      },
      chips: [...wordsOf(kept).map((w) => ({ key: "q", value: w, text: `“${w.replaceAll('"', "")}”` })),
              ...chips],
      waiting,
      remove: (chip) => {
        if (chip.key !== "q") return remove(chip);
        setWords(wordsOf(kept).filter((w) => w !== chip.value).join(" "));
      },
      clearAll: () => search({ page: 1 }, panelFromParams(new URLSearchParams(), registry), false, {}),
    }, query, panel, asked, results, error, total,
    panelOpen: fold.open,
    counts: counts.data,
    busy: !error && !reply.data,
    note: error ? null : reply.data ?? reply.stale,
    chips,
    start: (results.page - 1) * results.page_size,
    search,
    // Hiding the filters is not a search: the address changes in place, so Back leaves (20.13).
    fold: (open) => search({ panelChoice: fold.choiceOf(open), page: results.page }, panel, true, undefined, tidyTo),
    getSuggestPath: (text) => boxSuggestPath({ filters: filtersOf(panel), match: query.match }, text),
    getHref: (s) => suggestionHref(query, registry, s),
    onValue: (name, value) => edit(withValue(panel, name, value)),
    onPill: (key, value) => edit(withPill(panel, registry, key, value)),
    onTyping: setTyping,
    onRemove: remove,
  };
}
