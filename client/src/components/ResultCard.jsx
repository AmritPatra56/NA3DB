import { Link } from "react-router";
import { useState } from "react";
import { cardParts, entryHref, threeDHref, THREE_D_ONLY } from "../resultCard.js";
import { go } from "../address.js";
import HelpNote from "./HelpNote.jsx";
import { useHelp } from "../hooks/useHelp.js";
import SeqMatch from "./SeqMatch.jsx";
import StructureThumb from "./StructureThumb.jsx";

function ResultCard({ entry, help }) {
  const [more, setMore] = useState(false);
  const p = cardParts(entry);
  const href = entryHref(entry.pdb_id);
  const note = useHelp();
  const notes = { "Confal score": help?.["confal-score"], "NAPASCO_G": help?.["napasco-g"] };

  function open(e) {
    if (e.target.closest("a, .card_more, .help")) return;
    go(href);
  }

  return (
    <article className={more ? "result_card show_more" : "result_card"} data-id={entry.pdb_id} onClick={open}>
      <div className="card_side">
        <div className="card_picture" aria-hidden="true"><StructureThumb pdbId={entry.pdb_id} /></div>
        <Link className="card_3d" to={threeDHref(entry.pdb_id)} state={THREE_D_ONLY} title={`Open the 3D model of ${entry.pdb_id} on its own`}>Explore in 3D</Link>
      </div>
      <div className="card_head">
        <h3 className="card_id">
          <Link to={href}>{entry.pdb_id}</Link>
          {entry.polymer_type && <> <span className="card_badge">{entry.polymer_type}</span></>}
        </h3>
        <p className="card_title">{entry.title}</p>
        <p className="card_when">{p.when}</p>
      </div>
      <dl className="card_facts">
        {p.facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}{notes[label] && <HelpNote name={label} text={notes[label]} label={`What ${label} means`}
                                               open={note.open === label} onToggle={note.onToggle} onClose={note.onClose} />}</dt>
            <dd>{typeof value === "string" ? value : <>{value.n} <small>({value.wc} WC)</small></>}</dd>
          </div>
        ))}
      </dl>
      {entry.seq_match && <SeqMatch pdbId={entry.pdb_id} match={entry.seq_match} />}
      <div className="card_brief">
        {p.nums.length > 0 && (
          <div className="card_nums">
            {p.nums.map(([label, n]) => <div key={label}><b>{n}</b><span>{label}</span></div>)}
          </div>
        )}
        {p.brief && <p className="card_cite">{p.brief}</p>}
        {(p.residues.length > 0 || p.ligandChip) && (
          <p className="card_chips">
            {p.residues.map((r) => <span className="card_chip" key={r}>{r}</span>)}
            {p.ligandChip && <span className="card_chip card_chip_dim">{p.ligandChip}</span>}
          </p>
        )}
        <div className="card_actions">
          <button type="button" className="card_more" aria-expanded={more} onClick={() => setMore(!more)}>
            <span>{more ? "Less" : "More"}</span> <i className="arrow" aria-hidden="true"></i>
          </button>
        </div>
      </div>
      <div className="card_rest">
        {p.rows.map((row) => (
          <div className={row.searched ? "card_field searched" : "card_field"} data-key={row.key} key={row.key}>
            <div className="card_label">{row.label}</div>
            <div className="card_value">{row.value}</div>
          </div>
        ))}
      </div>
    </article>
  );
}

export default ResultCard;
