import { useOutletContext } from "react-router";
import { useEffect, useState } from "react";
import Hero from "./Hero.jsx";
import SearchBox from "./SearchBox.jsx";
import LandingUnder from "./LandingUnder.jsx";
import ExampleLine from "./ExampleLine.jsx";
import BrowseColumns from "./BrowseColumns.jsx";
import Stats from "./Stats.jsx";
import ErrorPage from "./ErrorPage.jsx";
import { useApi } from "../hooks/useApi.js";
import { leaveSearch } from "../hooks/useHistory.js";
import { failureOf } from "../api.js";
import { answerRow, toggleTick, picksOf, boxRows, withoutChip, removalWays } from "../answers.js";
import { boxUrl } from "../pick.js";
import { searchable } from "../query.js";
import { go } from "../address.js";
import { BOX_PICK_GOES, COUNT_SETTLE_MS } from "../constants.js";
import PasteBox from "./paste/PasteBox.jsx";
import { useZeroHints } from "../hooks/useZeroHints.js";

function Landing() {
  const [text, setText] = useState("");
  const [answers, setAnswers] = useState({});
  // The paste box under the main box (13.10): null when shut, else the text it opens with.
  const [paste, setPaste] = useState(null);
  // Bumped by an example under the box: the box takes focus and opens its dropdown (25.8).
  const [focusBox, setFocusBox] = useState(0);
  // Dropdown picks held in the box, one per filter ({ ligand: item }); only Search opens the results (25.8).
  const [held, setHeld] = useState({});
  const cards = useApi("/api/browse");
  const stats = useApi("/api/stats");
  const error = cards.error ?? stats.error;
  const failed = Boolean(error);
  const { onFailed } = useOutletContext();
  useEffect(() => {
    onFailed(failed);
  }, [failed, onFailed]);

  // On the home page no search is current, so the rail shows no step (19.21).
  useEffect(() => leaveSearch(), []);

  const failure = error && failureOf(error, "/");
  const title = failure ? `NA3DB · ${failure.heading}` : "NA3DB";
  useEffect(() => {
    document.title = title;
  }, [title]);

  const typed = text.trim();
  const picks = picksOf(cards.data ?? [], answers);
  const chosen = picks.length > 0 || Object.keys(held).length > 0;
  const rows = boxRows(cards.data ?? [], answers, held);
  const queryOf = (base, a, h, words) => boxUrl(base, words, picksOf(cards.data ?? [], a), h);
  const chosenUrl = (base) => queryOf(base, answers, held, typed);

  const typedCount = useApi(searchable(typed) ? "/api/count?q=" + encodeURIComponent(typed) : null, COUNT_SETTLE_MS);
  const pickCount = useApi(chosen ? "/api/count?" + chosenUrl("") : null, COUNT_SETTLE_MS);
  const pickTotal = pickCount.data?.total;
  // Nothing matches: what each pick, or the typed words, would give if taken out (25.8).
  const ways = pickTotal === 0 ? removalWays(rows, answers, held, searchable(typed) ? typed : "", (a, h, w) => queryOf("", a, h, w)) : [];
  const hints = useZeroHints(ways, COUNT_SETTLE_MS);

  const answer = (label, target) => setAnswers((prev) => answerRow(prev, label, target));
  const tick = (label, option) => setAnswers((prev) => toggleTick(prev, label, option));
  const toSearch = (query) => go("/search?" + query);

  const search = (e) => {
    e.preventDefault();
    toSearch(chosen ? chosenUrl("") : new URLSearchParams(new FormData(e.currentTarget)).toString());
  };

  // On the home page a dropdown pick only goes into the box: the user may still answer the cards,
  // and Search opens the results (25.8). A filter or an author gets its own row (one each, a new pick
  // replaces it); a phrase or an entry ID becomes the typed text.
  const pickName = (item) => {
    const row = item.filter ?? (item.kind === "authors" ? "author" : null);
    if (row) {
      setHeld((prev) => ({ ...prev, [row]: item }));
      setText("");
    } else setText(item.value);
  };
  const removeChip = (chip) => {
    if (chip.words) return setText("");
    const left = withoutChip(answers, held, chip);
    setAnswers(left.answers);
    setHeld(left.held);
  };
  const clearAll = () => { setAnswers({}); setHeld({}); setText(""); };

  if (failure) return <ErrorPage heading={failure.heading} message={failure.message} />;
  return (
    <div className={chosen ? "landing_page picked" : "landing_page"}>
      <div className="landing">
        <div className="landing_inner">
          <Hero />
          {/* A pasted list turns the box into the list box (13.10). */}
          {paste !== null
            ? <PasteBox key={paste} start={paste} onClose={() => setPaste(null)} />
            : <SearchBox text={text} onText={setText} rows={rows} onRemove={removeChip} blocked={pickTotal === 0}
                         where={BOX_PICK_GOES} foot={searchable(typed)
                           ? `Picking one puts it in its row. Not picked, “${typed}” is searched as any text.`
                           : "Picking one puts it in its row. Search shows the results."}
                         onClear={clearAll} onSearch={search} onPick={pickName} onPasteList={setPaste}
                         focusBox={focusBox} />}
          {paste === null && <ExampleLine onPick={(ex) => { setText(ex); setFocusBox(focusBox + 1); }} />}
          <LandingUnder pasting={paste !== null} onPaste={() => setPaste(paste === null ? "" : null)}
                        fullUrl={"/search?" + chosenUrl("panel=open")} chosen={chosen} pickTotal={pickTotal}
                        hints={hints} onRemove={removeChip} typedCount={typedCount.data} />

          <p className="browse_lead">Not sure what to type? Start from what you know.</p>
          <BrowseColumns cards={cards.data ?? []} answers={answers} onAnswer={answer} onTick={tick} />

          <Stats stats={stats.data} />
        </div>
      </div>
    </div>
  );
}

export default Landing;
