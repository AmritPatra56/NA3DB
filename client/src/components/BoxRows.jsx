import { joinWord } from "../answers.js";
import { BOX_ROW_NAMES, BOX_ROW_NOTES } from "../constants.js";

// The picks in the home page box and in Full search, one row per question, each with a × to take it
// back (25.8). `tail` (such as Clear all) ends the last row.
function BoxRows({ rows, onRemove, tail = null }) {
  return rows.map(({ area, chips }, r) => (
    <div className="box_row" key={area}>
      <span className="box_label" title={BOX_ROW_NOTES[area]}>{BOX_ROW_NAMES[area]}</span>
      {chips.map((chip, i) => {
        const word = joinWord(chips[i - 1], chip);
        return (
          <span className="box_pick" key={chip.id ?? chip.held ?? chip.answer + "|" + (chip.option ?? "")}>
            {word && <span className="box_join">{word}</span>}
            <span className={chip.not ? "box_chip box_chip_not" : "box_chip"}>
              {chip.text}
              <button type="button" className="box_chip_x" aria-label={"Remove " + chip.text}
                      onClick={() => onRemove(chip)}>×</button>
            </span>
          </span>
        );
      })}
      {r === rows.length - 1 && tail}
    </div>
  ));
}

export default BoxRows;
