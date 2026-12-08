import { Link } from "react-router";
import { entryHref, lineParts } from "../resultCard.js";
import { go } from "../address.js";
import { hitHref, hitWhere } from "../seqHit.js";

function ResultLine({ entry }) {
  const p = lineParts(entry);
  const hit = entry.seq_match?.hits[0];
  return (
    <div className="result_row" data-id={entry.pdb_id} onClick={(e) => { if (!e.target.closest("a")) go(entryHref(entry.pdb_id)); }}>
      <div className="result_meta">
        <div className="result_id">{entry.pdb_id}</div>
        <div className="result_date">{p.date}</div>
        <div className="result_res">{p.resolution}</div>
      </div>
      <div className="result_main">
        <div className="result_text">
          <div className="result_title">{entry.title}</div>
          {hit && (
            <div className="result_seq">
              Match in {hitWhere(hit)} <code><mark>{hit.hit}</mark></code> <Link to={hitHref(entry.pdb_id, hit)}>Show in 1D/2D</Link>
            </div>
          )}
        </div>
        <div className="result_method">{p.method}</div>
      </div>
    </div>
  );
}

export default ResultLine;
