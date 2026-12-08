import { useEffect, useRef } from "react";
import TopSearch from "./TopSearch.jsx";
import ChipsBar from "./ChipsBar.jsx";
import FilterPanel from "./FilterPanel.jsx";
import PanelHandle from "./PanelHandle.jsx";
import ResultsHeader from "./ResultsHeader.jsx";
import ResultsList from "./ResultsList.jsx";
import ResultsState from "./ResultsState.jsx";
import Pagination from "./Pagination.jsx";
import SearchNote from "./SearchNote.jsx";
import NotFound from "./NotFound.jsx";
import { useSearch } from "../hooks/useSearch.js";
import { useListPlace } from "../hooks/useListPlace.js";
import { withValue } from "../panelForm.js";
import { countLabel } from "../countLabel.js";

function SearchPage() {
  const s = useSearch();
  const { registry, query, panel, results, search } = s;
  const list = useRef(null);
  useListPlace(list, !s.busy);

  useEffect(() => {
    document.title = "NA3DB · Full search";
  }, []);

  return (
    <div className="workspace">
      {query && <TopSearch registry={registry} query={query} values={panel.values} onValue={s.onBox}
                           onMatch={(match) => search({ match, page: 1 })}
                           getSuggestPath={s.getSuggestPath} onPick={s.onBoxPick}
                           count={s.total.box} onSuggest={s.onBoxSuggest} />}
      <ChipsBar chips={s.chips} onRemove={s.onRemove} />
      <div className="workspace_body">
        <FilterPanel registry={registry} panel={panel} counts={s.counts} asked={s.asked}
                     open={s.panelOpen} busy={s.busy} label={countLabel(s.total.value)}
                     onValue={s.onValue} onFill={s.onFill} onPill={s.onPill}
                     onSubmit={() => search({ page: 1 })} />
        {query && <PanelHandle open={query.panelOpen} count={s.chips.length}
                               onToggle={() => search({ panelOpen: !query.panelOpen, page: results.page }, panel, true)} />}
        <div className="results_area">
          {query && <ResultsHeader registry={registry} query={query}
                                   total={results.total} start={s.start} shown={results.results.length}
                                   onSort={(sort) => search({ sort, page: 1 })}
                                   onPerPage={(perPage) => search({ perPage, page: 1 })}
                                   onView={(view) => search({ view, page: results.page }, panel, true)} />}
          {results.not_found?.length > 0 && <NotFound ids={results.not_found} />}
          <SearchNote reply={s.note} onPhrase={(phrase) => search({ page: 1 }, withValue(panel, "q", phrase))} />
          <div className="results_area_body" ref={list}>
            <ResultsList entries={results.results} view={query?.view ?? "cards"} hidden={s.busy} />
            <ResultsState busy={s.busy} error={s.error?.message} empty={!s.busy && !s.error && results.total === 0}
                          suggestions={results.suggestions ?? []} getHref={s.getHref}
                          onPick={(x) => search({ page: 1 }, withValue(panel, x.field, x.value))} />
          </div>
          <Pagination page={results.page} pages={results.pages} onPage={(page) => search({ page })} />
        </div>
      </div>
    </div>
  );
}

export default SearchPage;
