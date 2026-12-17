import { Link } from "react-router";
import LandingCount from "./LandingCount.jsx";
import ZeroHint from "./ZeroHint.jsx";
import { pickWords } from "../pick.js";

// Under the box, not beside Search, so Search stays the one main button (10.12, as RCSB does).
// Full search carries the text and picks; the count of either sits on the right.
function LandingUnder({ pasting, onPaste, fullUrl, chosen, pickTotal, hints, onRemove, typedCount }) {
  return (
    <div className="landing_under">
      <button type="button" className="download download_quiet landing_paste" aria-expanded={pasting}
              onClick={onPaste}>
        {pasting ? "Back to search" : "Paste a list of IDs"}
      </button>
      <Link className="download download_quiet landing_advanced" to={fullUrl}>Full search</Link>
      {chosen && pickTotal === 0
        ? <ZeroHint ways={hints} onRemove={onRemove} />
        : chosen
        ? <p className="landing_count" aria-live="polite">{pickTotal === undefined ? "" : pickWords(pickTotal)}</p>
        : <LandingCount result={typedCount} />}
    </div>
  );
}

export default LandingUnder;
