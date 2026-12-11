import { Link, useOutletContext } from "react-router";
import { useEffect, useState } from "react";
import Hero from "./Hero.jsx";
import SearchBox from "./SearchBox.jsx";
import LandingCount from "./LandingCount.jsx";
import BrowseColumns from "./BrowseColumns.jsx";
import Stats from "./Stats.jsx";
import ErrorPage from "./ErrorPage.jsx";
import { useApi } from "../hooks/useApi.js";
import { leaveSearch } from "../hooks/useHistory.js";
import { failureOf } from "../api.js";
import { answerRow, toggleTick, picksOf } from "../answers.js";
import { pickSummary, pickUrl, pickWords } from "../pick.js";
import { searchable } from "../query.js";
import { go } from "../address.js";
import { COUNT_SETTLE_MS } from "../constants.js";
import PasteBox from "./paste/PasteBox.jsx";

function Landing() {
  const [text, setText] = useState("");
  const [answers, setAnswers] = useState({});
  // The paste box under the main box (13.10): null when shut, else the text it opens with.
  const [paste, setPaste] = useState(null);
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
  const summary = picks.length ? pickSummary(picks, typed) : "";

  const typedCount = useApi(searchable(typed) ? "/api/count?q=" + encodeURIComponent(typed) : null, COUNT_SETTLE_MS);
  const pickCount = useApi(picks.length ? "/api/count?" + pickUrl("", typed, picks) : null, COUNT_SETTLE_MS);
  const pickTotal = pickCount.data?.total;

  const answer = (label, target) => setAnswers((prev) => answerRow(prev, label, target));
  const tick = (label, option) => setAnswers((prev) => toggleTick(prev, label, option));
  const toSearch = (query) => go("/search?" + query);

  const search = (e) => {
    e.preventDefault();
    toSearch(picks.length ? pickUrl("", typed, picks) : new URLSearchParams(new FormData(e.currentTarget)).toString());
  };

  const pickName = (item) => {
    if (item.href) {
      go(item.href);
      return;
    }
    setText(item.filter ? "" : item.value);
    if (item.filter) toSearch(picks.length ? pickUrl("", "", picks, { [item.filter]: item.value })
                                           : new URLSearchParams({ [item.filter]: item.value }).toString());
    else toSearch(picks.length ? pickUrl("", item.value, picks) : new URLSearchParams({ q: item.value }).toString());
  };

  if (failure) return <ErrorPage heading={failure.heading} message={failure.message} />;
  return (
    <div className={picks.length ? "landing_page picked" : "landing_page"}>
      <div className="landing">
        <div className="landing_inner">
          <Hero />
          {/* A pasted list turns the box into the list box (13.10). */}
          {paste !== null
            ? <PasteBox key={paste} start={paste} onClose={() => setPaste(null)} />
            : <SearchBox text={text} onText={setText} summary={summary} blocked={pickTotal === 0}
                         onClear={() => setAnswers({})} onSearch={search} onPick={pickName} onPasteList={setPaste} />}
          {/* Under the box, not beside Search, so Search stays the one main button (10.12, as RCSB does).
              Full search carries the text and picks; the count of either sits on the right. */}
          <div className="landing_under">
            <button type="button" className="download download_quiet landing_paste" aria-expanded={paste !== null}
                    onClick={() => setPaste(paste === null ? "" : null)}>
              {paste === null ? "Paste a list of IDs" : "Back to search"}
            </button>
            <Link className="download download_quiet landing_advanced"
                  to={"/search?" + pickUrl("panel=open", typed, picks)}>Full search</Link>
            {picks.length
              ? <p className="landing_count" aria-live="polite">{pickTotal === undefined ? "" : pickWords(pickTotal)}</p>
              : <LandingCount result={typedCount.data} />}
          </div>

          <p className="browse_lead">Not sure what to type? Start from what you know.</p>
          <BrowseColumns cards={cards.data ?? []} answers={answers} onAnswer={answer} onTick={tick} />

          <Stats stats={stats.data} />
        </div>
      </div>
    </div>
  );
}

export default Landing;
