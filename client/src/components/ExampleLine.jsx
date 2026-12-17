import { SEARCH_EXAMPLES } from "../constants.js";

function ExampleLine({ onPick }) {
  return (
    <p className="landing_try">
      <b>Examples:</b>
      {SEARCH_EXAMPLES.map((ex) => (
        <button type="button" key={ex.text} className="example_pill" title={ex.kind}
                onClick={() => onPick(ex.text)}>{ex.text}</button>
      ))}
    </p>
  );
}

export default ExampleLine;
