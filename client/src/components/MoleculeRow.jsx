import { Fragment } from "react";
import Sequence from "./Sequence.jsx";

const none = <span className="molecule_sub">none</span>;

// Each missing run of a nucleic-acid chain is a link that picks it in the views (13.3).
function Missing({ parts, onPick }) {
  return parts.map((part, n) => (
    <Fragment key={n}>
      {n > 0 && "; "}{part.chain && `${part.chain}: `}
      {part.runs.map((run, k) => (
        <Fragment key={k}>
          {k > 0 && ", "}
          {run.at
            ? <button type="button" className="link_button" title="Show it in Views" onClick={() => onPick(run.at)}>{run.text}</button>
            : run.text}
        </Fragment>
      ))}
      {part.more > 0 && `, + ${part.more} more gaps`}
    </Fragment>
  ));
}

function MoleculeRow({ pdbId, row, onPickMissing }) {
  return (
    <>
      <tr>
        <td>{row.name}{row.length && <div className="molecule_sub">{row.length}</div>}</td>
        <td>
          {row.chains.map((chain, i) => (
            <Fragment key={chain.name}>{i > 0 && ", "}<span title={chain.title ?? undefined}>{chain.name}</span></Fragment>
          ))}
        </td>
        <td>{row.modelled ?? none}{row.missing && (
          <div className="molecule_sub">
            missing {row.missing_at && onPickMissing ? <Missing parts={row.missing_at} onPick={onPickMissing} /> : row.missing}
          </div>
        )}</td>
        <td>{row.numbering ?? none}</td>
        <td>
          {row.links.length === 0 && none}
          {row.links.map((link) => (
            <div key={link.text}>{link.url ? <a target="_blank" rel="noopener" href={link.url}>{link.text}</a> : link.text}</div>
          ))}
        </td>
      </tr>
      {row.sequence && (
        <tr className="sequence_row">
          <td colSpan={5}><Sequence pdbId={pdbId} entityId={row.entity_id} sequence={row.sequence} /></td>
        </tr>
      )}
    </>
  );
}

export default MoleculeRow;
