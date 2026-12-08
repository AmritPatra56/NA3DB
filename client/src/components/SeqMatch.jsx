import { Link } from "react-router";
import { number } from "../format.js";
import { hitHref, hitWhere } from "../seqHit.js";

// Where a sequence search matched in this entry (13.9): its own strip across the card, so it never crowds the facts.
function SeqMatch({ pdbId, match }) {
  return (
    <div className="card_seq">
      <span className="card_seq_label">Sequence match</span>
      <div className="card_seq_hits">
        {match.hits.map((h) => (
          <p key={`${h.asym} ${h.at}`}>
            <span className="card_seq_where">{hitWhere(h)}</span>{" "}
            <code>{h.before}<mark>{h.hit}</mark>{h.after}</code>{" "}
            <Link to={hitHref(pdbId, h)}>Show in 1D/2D</Link>
          </p>
        ))}
        {match.more > 0 && <p className="card_seq_more">and {number(match.more)} more {match.more === 1 ? "match" : "matches"}</p>}
      </div>
    </div>
  );
}

export default SeqMatch;
