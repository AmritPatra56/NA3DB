import { useEffect, useRef } from "react";
import WordBox from "./WordBox.jsx";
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
import { useApi } from "../hooks/useApi.js";
import { withValue } from "../panelForm.js";
import { countLabel } from "../countLabel.js";

function SearchPage() {
  const s = useSearch();
  const { registry, query, panel, results, search } = s;
  const list = useRef(null);
  const view = query?.view ?? "cards";
  const help = useApi(view === "cards" ? "/api/help" : null); // only cards have a ?
  useListPlace(list, !s.busy);
  const label = countLabel(s.total.value);

  useEffect(() => {
    document.title = "NA3DB · Full search";
  }, []);

  return (
    <div className="workspace">
      <ChipsBar chips={s.words.chips} onRemove={s.words.remove} />
      <div className="workspace_body">
        <FilterPanel registry={registry} panel={panel} counts={s.counts} asked={s.asked}
                     open={s.panelOpen} busy={s.busy} label={label}
                     onValue={s.onValue} onPill={s.onPill} onTyping={s.onTyping}
                     onSubmit={() => s.words.commit()}
                     top={query && <WordBox words={s.words} getSuggestPath={s.getSuggestPath} entries={results.total} />} />
        {query && <PanelHandle open={query.panelOpen} count={s.words.chips.length}
                               onToggle={() => s.fold(!query.panelOpen)} />}
        <div className="results_area">
          {query && <ResultsHeader registry={registry} query={query}
                                   total={results.total} start={s.start} shown={results.results.length}
                                   onSort={(sort) => search({ sort, page: 1 })}
                                   onPerPage={(perPage) => search({ perPage, page: 1 })}
                                   onView={(view) => search({ view, page: results.page }, panel, true)} />}
          {results.not_found?.length > 0 && <NotFound ids={results.not_found} />}
          <SearchNote reply={s.note} onPhrase={(phrase) => search({ page: 1 }, withValue(panel, "q", phrase))} />
          <div className="results_area_body" ref={list}>
            <ResultsList entries={results.results} view={view} hidden={s.busy} help={help.data} />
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
