import { Link } from "react-router";
import ThemeButton from "./ThemeButton.jsx";
import { useHistory, useHistoryOpen, setHistoryOpen } from "../hooks/useHistory.js";
import { liveStep, searchHref } from "../history.js";
import { MARK_LIGHT, MARK_DEEP, LETTER } from "../logo.js";

function Rail({ active, report, carry, back }) {
  const item = (name) => `rail-item ${active === name ? "active" : ""}`;
  const history = useHistory();
  const open = useHistoryOpen();
  const live = liveStep(history);
  const searchTo = back ? searchHref(history) : "/search" + carry;
  const searchTitle = back && live ? `Back to your search (step ${live.step.s})` : "Full search";
  return (
    <div className="rail">
      <div className="rail-icons">
        <Link to="/" className="rail-logo" title="NA3DB home" aria-label="NA3DB home">
            <svg className="mark" viewBox="0 0 2705 2774" aria-hidden="true">
              {MARK_LIGHT.map((d) => <path className="mark_light" d={d} key={d} />)}
              {MARK_DEEP.map((d) => <path className="mark_deep" d={d} key={d} />)}
              {["N", "A", "D", "B", "THREE"].map((l) => <path className="mark_word" d={LETTER[l]} key={l} />)}
            </svg>
        </Link>
        <Link to={searchTo} className={item("search")} data-page="/search" title={searchTitle} aria-label={searchTitle}>
          <img src="/assets/search.svg" alt="Search" />
        </Link>
        <button type="button" className={`rail-item rail-q ${open ? "active" : ""}`} title="Your searches"
                aria-expanded={open} aria-controls="history_panel" onClick={() => setHistoryOpen(!open)}>
          <img src="/assets/Q.png" alt="Your searches" className="icon-narrow" />
          {live && <span className="rail_badge">{live.step.s}</span>}
        </button>
        {report && (
          <Link to={"/report" + carry} className={item("report")} data-page="/report" title="Report">
            <img src="/assets/report.svg" alt="Report" />
          </Link>
        )}
      </div>
      <ThemeButton />
    </div>
  );
}

export default Rail;
