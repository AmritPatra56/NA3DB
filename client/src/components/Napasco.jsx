import { number } from "../format.js";
import CountPick from "./CountPick.jsx";
import { rowKey } from "../lbn.js";
import { scoreText, RATINGS, pairsText, annotationTotal, twiceWords, pairName } from "../napasco.js";

// Part 2 of Base pairs. The ratings count annotations, and one pair can have two, so they can outnumber the pairs.
function Napasco({ napasco, shownModel, rows, oneChain, onFindRow, pickProps, line }) {
  const { models } = napasco;
  const total = annotationTotal(napasco);
  const twice = twiceWords(napasco, rows, models.length);
  return (
    <>
      <div className="bp_rule"></div>
      <div id="bp-napasco" className="bp_heading">2. How good are they (NAPASCO)</div>
      <div className="napasco_block">
        <div className="napasco_score"><b>{scoreText(napasco.score)}</b><span>NAPASCO_G</span></div>
        <div className="napasco_side">
          <div className="bp_line bp_dim">{number(total)} annotations for {pairsText(napasco.pairs, models.length)}</div>
          <div className="pair_bar" role="img" aria-label={RATINGS.map((r) => `${napasco[r.key]} ${r.label}`).join(", ")}>
            {RATINGS.filter((r) => napasco[r.key]).map((r) => (
              <span key={r.key} className={`rating_${r.key}`} style={{ flex: napasco[r.key] }}>
                {total > 0 && napasco[r.key] / total >= 0.15 && <>{number(napasco[r.key])}<span className="pair_bar_label">{r.label}</span></>}
              </span>
            ))}
          </div>
          <div className="pair_legend">
            {RATINGS.map((r) => (
              <CountPick key={r.key} pick={{ by: "rating", key: r.key }} disabled={!napasco[r.key]} title="Show these pairs in the views" {...pickProps}>
                <i className={`rating_${r.key}`}></i>{r.label} {number(napasco[r.key])}
              </CountPick>
            ))}
          </div>
          {line}
          {twice && (
            <p className="bp_note">
              {twice.before}
              {twice.rows.map((row, i) => (
                <span key={rowKey(row)}>
                  {i > 0 && ", "}
                  <button type="button" className="link_button" title="Show this pair in the table"
                          onClick={() => onFindRow(rowKey(row))}>{pairName(row, oneChain)}</button>
                </span>
              ))}
              {twice.after}
            </p>
          )}
        </div>
      </div>
      {models.length > 0 && (
        <details className="pair_list">
          <summary>Scores of the {number(models.length)} models</summary>
          <div className="molecule_scroll">
            <table className="molecule_table napasco_table">
              <tbody>
                <tr><th>Model</th><th className="num">NAPASCO_G</th><th className="num">Pairs</th>{RATINGS.map((r) => <th key={r.key} className="num">{r.label}</th>)}</tr>
                {/* The model whose pairs the rest of the page shows. */}
                {models.map((m) => (
                  <tr key={m.model} className={m.model === shownModel ? "model_shown" : undefined}
                      title={m.model === shownModel ? "The model shown on this page" : undefined}>
                    <td>{m.model}</td><td className="num">{scoreText(m.score)}</td><td className="num">{number(m.pairs)}</td>
                    {RATINGS.map((r) => <td key={r.key} className="num">{number(m[r.key])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </>
  );
}

export default Napasco;
