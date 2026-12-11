import { useState } from "react";
import { Link } from "react-router";
import { useHistory, forgetSearches } from "../hooks/useHistory.js";
import { changeOf, parentOf, lastAt, stepsCsv } from "../history.js";
import { jump } from "../address.js";
import { number } from "../format.js";

const startOfToday = () => new Date().setHours(0, 0, 0, 0);

const fileName = (question) =>
  "na3db-" + (question.steps[0].parts.join(" ").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "search") + "-steps.csv";

function download(question) {
  const blob = new Blob([stepsCsv(question, window.location.origin)], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName(question);
  a.click();
  URL.revokeObjectURL(a.href);
}

function Question({ question, current, onPick }) {
  return (
    <li className="history_question">
      <div className="history_question_head">
        <span className="history_label">{question.steps[0].parts.join(" · ")}</span>
        <button type="button" className="link_button history_csv" onClick={() => download(question)}>Download steps</button>
      </div>
      <ol>
        {question.steps.map((s) => {
          const parent = parentOf(question, s);
          const here = current?.q === question.n && current.s === s.s;
          return (
            <li key={s.s} className="history_row" aria-current={here ? "step" : undefined}>
              <button type="button" className="history_step" title={s.parts.join(" · ")}
                      onClick={() => { jump(s.address); onPick?.(s); }}>
                <span className="history_s">{s.s}</span>
                <span className="history_label">
                  {changeOf(question, s) || "the same search"}
                  {s.from && parent && <span className="history_from"> from step {parent.s}</span>}
                </span>
                <span className="history_count">{s.count == null ? "" : number(s.count)}</span>
              </button>
              <Link className="history_report" to={"/report" + s.address.slice("/search".length)}
                    onClick={() => onPick?.(s)} aria-label={`Report of step ${s.s} of ${question.steps[0].parts.join(" · ")}`}>Report</Link>
            </li>
          );
        })}
      </ol>
    </li>
  );
}

// Questions newest first, each with its steps in order (19.23, 19.21).
function HistoryList({ onPick }) {
  const history = useHistory();
  const [asking, setAsking] = useState(false);
  const questions = [...history.questions].reverse();
  const today = startOfToday();
  const recent = questions.filter((q) => lastAt(q) >= today);
  const earlier = questions.filter((q) => lastAt(q) < today);
  const steps = questions.reduce((n, q) => n + q.steps.length, 0);
  const list = (qs) => <ol className="history_questions">{qs.map((q) => <Question key={q.n} question={q} current={history.current} onPick={onPick} />)}</ol>;

  if (questions.length === 0) {
    return <p className="history_empty">No searches yet. Each search you start is kept here, with each change you make to it as step 1, 2, 3.</p>;
  }
  return (
    <div className="history_list">
      {recent.length > 0 && <><h3 className="history_day">Today</h3>{list(recent)}</>}
      {earlier.length > 0 && (
        <details className="history_earlier" open={recent.length === 0}>
          <summary>Earlier ({earlier.length} {earlier.length === 1 ? "search" : "searches"})</summary>
          {list(earlier)}
        </details>
      )}
      <div className="history_clear">
        {asking ? (
          <>
            <span>Clear all {steps} steps?</span>
            <button type="button" onClick={() => { forgetSearches(); setAsking(false); }}>Yes</button>
            <button type="button" onClick={() => setAsking(false)}>Cancel</button>
          </>
        ) : (
          <button type="button" onClick={() => setAsking(true)}>Clear all</button>
        )}
      </div>
    </div>
  );
}

export default HistoryList;
