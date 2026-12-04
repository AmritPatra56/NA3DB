import { number } from "../format.js";
import { scoreText, RATINGS, pairsText } from "../napasco.js";

// The pair total counts pairs; the ratings count annotations, so they sit on a line of their own.
function Napasco({ napasco, shownModel }) {
  const { models } = napasco;
  return (
    <>
      <div id="bp-napasco" className="pair_caption">NAPASCO</div>
      <div className="napasco_line">
        <span><b>Score {scoreText(napasco.score)}</b></span>
        <span>{pairsText(napasco.pairs, models.length)}</span>
        <span>{number(napasco.unpaired)} unpaired</span>
      </div>
      <div className="napasco_line napasco_ratings">
        <span>Annotations:</span>
        {RATINGS.map((r) => <span key={r.key}>{r.label} {number(napasco[r.key])}</span>)}
      </div>
      {models.length > 0 && (
        <details className="pair_list">
          <summary>Scores of the {number(models.length)} models</summary>
          <div className="molecule_scroll">
            <table className="molecule_table napasco_table">
              <tbody>
                <tr><th>Model</th><th>Score</th><th>Pairs</th>{RATINGS.map((r) => <th key={r.key}>{r.label}</th>)}</tr>
                {/* The model whose pairs the rest of the page shows. */}
                {models.map((m) => (
                  <tr key={m.model} className={m.model === shownModel ? "model_shown" : undefined}
                      title={m.model === shownModel ? "The model shown on this page" : undefined}>
                    <td>{m.model}</td><td>{scoreText(m.score)}</td><td>{number(m.pairs)}</td>
                    {RATINGS.map((r) => <td key={r.key}>{number(m[r.key])}</td>)}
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
