import { useState } from "react";
import { useHistory, forgetSearches } from "../hooks/useHistory.js";
import { fromLabel } from "../history.js";
import { jump } from "../address.js";
import { counted } from "../format.js";

// The steps, newest first (19.23).
function HistoryList({ onPick }) {
  const history = useHistory();
  const [asking, setAsking] = useState(false);
  const steps = [...history.steps].reverse();

  if (steps.length === 0) {
    return <p className="history_empty">No searches yet. Each search you run is kept here as Q1, Q2 and so on.</p>;
  }
  return (
    <div className="history_list">
      <ol>
        {steps.map((s) => (
          <li key={s.n}>
            <button type="button" className="history_step" aria-current={s.n === history.current ? "step" : undefined}
                    title={s.label} onClick={() => { jump(s.address); onPick?.(s); }}>
              <span className="history_n">Q{s.n}</span>
              <span className="history_label">{s.label}</span>
              <span className="history_count">{s.count == null ? "" : counted(s.count, "result", "results")}</span>
              {fromLabel(history, s) && <span className="history_from">{fromLabel(history, s)}</span>}
            </button>
          </li>
        ))}
      </ol>
      <div className="history_clear">
        {asking ? (
          <>
            <span>Clear all {steps.length} searches?</span>
            <button type="button" onClick={() => { forgetSearches(); setAsking(false); }}>Yes</button>
            <button type="button" onClick={() => setAsking(false)}>Cancel</button>
          </>
        ) : (
          <button type="button" onClick={() => setAsking(true)}>Clear history</button>
        )}
      </div>
    </div>
  );
}

export default HistoryList;
